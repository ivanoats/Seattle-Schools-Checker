import { accessConfig, accessIdentity } from './pilot-auth.js';
import { privateHeaders } from './pilot.js';
import { operationalLog } from '../core/operational-log.js';

const rows = async statement => (await statement.all()).results;
const reply = (status, body) => Response.json(body, { status, headers: privateHeaders });
const names = new Set(['session', 'overview', 'users', 'connections', 'checks', 'deliveries', 'audit']);

function page(url) {
  const integer = (key, fallback, max) => {
    const value = url.searchParams.get(key);
    if (value === null) return fallback;
    if (!/^\d{1,5}$/.test(value) || Number(value) > max || (key === 'limit' && Number(value) < 1)) throw new Error('invalid_page');
    return Number(value);
  };
  const familyId = url.searchParams.get('familyId');
  if (familyId !== null && !/^[a-zA-Z0-9_-]{1,64}$/.test(familyId)) throw new Error('invalid_family');
  return { limit: integer('limit', 25, 100), offset: integer('offset', 0, 10000), familyId };
}

async function overview(env, now) {
  const day = new Date(now - 86400000).toISOString();
  const week = new Date(now - 7 * 86400000).toISOString();
  const counts = (await rows(env.DB.prepare(`SELECT
    (SELECT count(*) FROM pilot_members m JOIN pilot_families f ON f.id=m.family_id WHERE f.revoked_at IS NULL) AS users,
    (SELECT count(*) FROM pilot_families WHERE revoked_at IS NULL) AS families,
    (SELECT count(*) FROM pilot_children k JOIN pilot_families f ON f.id=k.family_id WHERE f.revoked_at IS NULL) AS children,
    (SELECT count(*) FROM pilot_connections c JOIN pilot_families f ON f.id=c.family_id WHERE f.revoked_at IS NULL AND c.status='attention') AS attentionConnections,
    (SELECT count(*) FROM pilot_check_jobs WHERE state='queued') AS queuedJobs,
    (SELECT count(*) FROM pilot_check_jobs WHERE state='running') AS runningJobs,
    (SELECT count(*) FROM provider_checks WHERE status='unavailable' AND attempted_at>=?) AS failedChecks24h,
    (SELECT count(*) FROM pilot_report_deliveries WHERE state IN ('failed','unknown') AND updated_at>=?) AS deliveryIssues7d`)
    .bind(day, week)))[0];
  const latestChecks = await rows(env.DB.prepare(`SELECT provider,max(attempted_at) AS lastAttemptAt,
    max(CASE WHEN status='ok' THEN observed_at END) AS lastVerifiedAt FROM provider_checks GROUP BY provider`));
  return { counts, latestChecks };
}

async function listing(env, action, pagination) {
  const { limit, offset, familyId } = pagination;
  let sql = ''; let params = [];
  if (action === 'audit') {
    sql = 'SELECT id,action,created_at AS createdAt,request_id AS requestId FROM pilot_admin_audit ORDER BY created_at DESC,id LIMIT ? OFFSET ?';
    params = [limit + 1, offset];
  } else {
    const queries = {
      users: `SELECT m.subject,m.email,m.family_id AS familyId,m.created_at AS createdAt,f.revoked_at AS revokedAt,
        (SELECT count(*) FROM pilot_children k WHERE k.family_id=m.family_id) AS childCount
        FROM pilot_members m JOIN pilot_families f ON f.id=m.family_id
        WHERE (? IS NULL OR m.family_id=?) ORDER BY m.created_at DESC,m.subject`,
      connections: `SELECT c.id,c.family_id AS familyId,c.provider,c.status,c.reason,c.updated_at AS updatedAt,
        (SELECT max(pc.attempted_at) FROM provider_checks pc JOIN pilot_check_jobs j ON j.id=pc.run_id
          WHERE j.connection_id=c.id AND j.revision=c.revision) AS lastAttemptAt,
        (SELECT max(pc.observed_at) FROM provider_checks pc JOIN pilot_check_jobs j ON j.id=pc.run_id
          WHERE j.connection_id=c.id AND j.revision=c.revision AND pc.status='ok') AS lastVerifiedAt
        FROM pilot_connections c WHERE (? IS NULL OR c.family_id=?) ORDER BY c.updated_at DESC,c.id`,
      checks: `SELECT pc.run_id AS runId,pc.family_id AS familyId,pc.child_id AS childId,k.display_name AS childName,
        pc.provider,pc.runner,pc.status,pc.reason,pc.attempted_at AS attemptedAt,pc.observed_at AS observedAt
        FROM provider_checks pc LEFT JOIN pilot_children k ON k.family_id=pc.family_id AND k.id=pc.child_id
        WHERE (? IS NULL OR pc.family_id=?) ORDER BY pc.attempted_at DESC,pc.run_id,pc.family_id,pc.child_id,pc.provider`,
      deliveries: `SELECT d.family_id AS familyId,d.child_id AS childId,k.display_name AS childName,d.check_date AS date,
        d.state,d.attempts,d.updated_at AS updatedAt,d.reason,d.message_id AS messageId
        FROM pilot_report_deliveries d JOIN pilot_children k ON k.family_id=d.family_id AND k.id=d.child_id
        WHERE (? IS NULL OR d.family_id=?) ORDER BY d.check_date DESC,d.family_id,d.child_id`,
    };
    sql = `${queries[action]} LIMIT ? OFFSET ?`;
    params = [familyId, familyId, limit + 1, offset];
  }
  const results = await rows(env.DB.prepare(sql).bind(...params));
  return { items: results.slice(0, limit), nextOffset: results.length > limit && offset + limit <= 10000 ? offset + limit : null };
}

export async function handleAdmin(request, env, options = {}) {
  const requestId = options.requestId ?? crypto.randomUUID();
  if (env.ADMIN_ENABLED !== 'true' || !env.DB || !accessConfig(env)) return reply(404, { status: 'not_found' });
  const url = new URL(request.url);
  if (url.origin !== env.APP_ORIGIN || url.protocol !== 'https:') return reply(404, { status: 'not_found' });
  if (request.method !== 'GET') return reply(405, { status: 'read_only' });
  const action = url.pathname.slice('/api/admin/'.length);
  if (!names.has(action)) return reply(404, { status: 'not_found' });
  try {
    const identity = await accessIdentity(request, env, options);
    if (!identity) return reply(401, { status: 'sign_in_required' });
    const issuer = accessConfig(env).issuer;
    const grant = await rows(env.DB.prepare(`SELECT subject FROM pilot_admins
      WHERE issuer=? AND subject=? AND email=? AND revoked_at IS NULL`).bind(issuer, identity.subject, identity.email));
    if (!grant.length) {
      operationalLog('admin_access', { requestId, outcome: 'denied' }, options.log);
      return reply(403, { status: 'admin_required' });
    }
    let pagination = null;
    try { pagination = page(url); } catch { return reply(400, { status: 'invalid_filter' }); }
    const now = options.now ?? Date.now();
    // Audit must succeed before any cross-family metadata is returned.
    await env.DB.prepare('INSERT INTO pilot_admin_audit (id,issuer,subject,action,created_at,request_id) VALUES (?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), issuer, identity.subject, action, new Date(now).toISOString(), requestId).run();
    await env.DB.prepare('DELETE FROM pilot_admin_audit WHERE created_at<?').bind(new Date(now - 30 * 86400000).toISOString()).run();
    let data = { readOnly: true };
    if (action === 'overview') data = await overview(env, now);
    else if (action !== 'session') data = await listing(env, action, pagination);
    operationalLog('admin_access', { requestId, outcome: 'ok' }, options.log);
    return reply(200, { status: 'ok', asOf: new Date(now).toISOString(), ...data });
  } catch {
    operationalLog('admin_access', { requestId, outcome: 'error' }, options.log);
    return reply(503, { status: 'admin_unavailable' });
  }
}
