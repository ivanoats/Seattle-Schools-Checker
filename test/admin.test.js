import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { generateKeyPair, SignJWT } from 'jose';
import { handleAdmin } from '../src/cloudflare/admin.js';
import { operationalLog } from '../src/core/operational-log.js';
import worker from '../src/cloudflare/worker.js';

const now = Date.parse('2026-12-06T20:00:00Z');
const stamp = new Date(now).toISOString();
const origin = 'https://pilot.example';
const issuer = 'https://example.cloudflareaccess.com';
const keys = await generateKeyPair('RS256');
function token({ subject = 'operator', email = 'operator@example.com', audience = 'pilot', key = keys.privateKey } = {}) {
  return new SignJWT({ email }).setProtectedHeader({ alg: 'RS256' }).setSubject(subject).setIssuer(issuer)
    .setAudience(audience).setIssuedAt(now / 1000).setExpirationTime(now / 1000 + 3600).sign(key);
}

async function environment() {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec('PRAGMA foreign_keys=ON');
  for (const file of (await readdir(new URL('../worker/migrations/', import.meta.url))).filter(n => n.endsWith('.sql')).sort()) {
    sqlite.exec(await readFile(new URL(`../worker/migrations/${file}`, import.meta.url), 'utf8'));
  }
  for (const family of ['one', 'two']) {
    sqlite.prepare('INSERT INTO pilot_families VALUES (?,?,NULL)').run(family, stamp);
    sqlite.prepare('INSERT INTO pilot_members VALUES (?,?,?,?,?)').run(`member-${family}`, family, `${family}@example.com`, 'same-child', stamp);
    sqlite.prepare('INSERT INTO pilot_children VALUES (?,?,?)').run(family, 'same-child', `Child ${family}`);
    sqlite.prepare('INSERT INTO pilot_connections VALUES (?,?,?,?,?,?,?,?,?)')
      .run(`connection-${family}`, family, 'source', 'revision', 'SENSITIVE_CREDENTIAL', 'ready', null, stamp, stamp);
    sqlite.prepare('INSERT INTO pilot_check_jobs (id,connection_id,revision,slot,children,state,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)')
      .run(`run-${family}`, `connection-${family}`, 'revision', 'slot', '[]', 'done', stamp, stamp);
    sqlite.prepare('INSERT INTO provider_checks VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .run(`run-${family}`, family, 'same-child', 'source', 'synthetic', 'ok', null, stamp, stamp, '{"private":"SENSITIVE_STUDENT_WORK"}', stamp);
    sqlite.prepare(`INSERT INTO pilot_report_deliveries (family_id,child_id,check_date,recipient_revision,state,cutoff,updated_at,message_id)
      VALUES (?,?,?,'revision','sent',?,?,?)`).run(family, 'same-child', '2026-12-04', stamp, stamp, `ses-${family}`);
  }
  sqlite.prepare('INSERT INTO pilot_admins VALUES (?,?,?,?,NULL)').run(issuer, 'operator', 'operator@example.com', stamp);
  const statement = (sql, args = []) => ({ bind: (...values) => statement(sql, values),
    all: () => Promise.resolve({ results: sqlite.prepare(sql).all(...args) }), run: () => Promise.resolve(sqlite.prepare(sql).run(...args)) });
  return { sqlite, ADMIN_ENABLED: 'true', APP_ORIGIN: origin, ACCESS_TEAM_DOMAIN: 'example.cloudflareaccess.com', ACCESS_AUD: 'pilot', DB: { prepare: sql => statement(sql) } };
}
async function call(env, section, { jwt, method = 'GET', headers = {} } = {}) {
  return handleAdmin(new Request(`${origin}/api/admin/${section}`, { method,
    headers: { 'Cf-Access-Jwt-Assertion': jwt ?? await token(), ...headers } }), env,
  { keySet: keys.publicKey, now, log: () => undefined });
}

test('admin grants require verified issuer, subject and email; parent membership and bearer tokens grant nothing', async () => {
  const env = await environment();
  assert.equal((await call(env, 'session')).status, 200);
  const parent = await token({ subject: 'member-one', email: 'one@example.com' });
  assert.equal((await call(env, 'users', { jwt: parent })).status, 403);
  assert.equal((await call(env, 'users', { jwt: 'forged', headers: { 'Cf-Access-Authenticated-User-Email': 'operator@example.com', Authorization: 'Bearer fake-admin-token' } })).status, 401);
  assert.equal((await call(env, 'users', { jwt: await token({ audience: 'another-app' }) })).status, 401);
  const unrelated = await generateKeyPair('RS256');
  assert.equal((await call(env, 'users', { jwt: await token({ key: unrelated.privateKey }) })).status, 401);
  assert.equal((await call(env, 'users', { jwt: await token({ email: 'changed@example.com' }) })).status, 403);
  env.sqlite.prepare("UPDATE pilot_admins SET issuer='https://other.cloudflareaccess.com'").run();
  assert.equal((await call(env, 'users')).status, 403);
});

test('revoked and disabled admins fail closed and admin API has no write actions', async () => {
  const env = await environment();
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await call(env, 'users', { method })).status, 405);
  assert.equal((await call({ ...env, ADMIN_ENABLED: undefined }, 'session')).status, 404);
  assert.equal((await call({ ...env, ACCESS_AUD: '' }, 'session')).status, 404);
  env.sqlite.prepare('UPDATE pilot_admins SET revoked_at=?').run(stamp);
  assert.equal((await call(env, 'users')).status, 403);
  assert.equal(env.sqlite.prepare('SELECT count(*) n FROM pilot_admin_audit').get().n, 0);
});

test('operational projections exclude secrets and work, isolate overlapping child IDs, and bind filters', async () => {
  const env = await environment();
  for (const action of ['users', 'connections', 'checks', 'deliveries', 'audit', 'overview']) {
    const response = await call(env, action);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const body = await response.text();
    assert.doesNotMatch(body, /SENSITIVE_|credentials|observation|lease_hash|mapping_signature/);
  }
  const checks = await (await call(env, 'checks?familyId=two')).json();
  assert.equal(checks.items.length, 1); assert.equal(checks.items[0].childName, 'Child two');
  const deliveries = await (await call(env, 'deliveries?familyId=one')).json();
  assert.equal(deliveries.items[0].childName, 'Child one');
  const connections = await (await call(env, 'connections?familyId=two')).json();
  assert.equal(connections.items[0].lastVerifiedAt, stamp);
  for (const query of ['limit=101', 'limit=0', 'offset=-1', 'offset=10001', 'familyId=one%27%20OR%201=1']) {
    assert.equal((await call(env, `users?${query}`)).status, 400);
  }
  const first = await (await call(env, 'users?limit=1')).json();
  const second = await (await call(env, `users?limit=1&offset=${first.nextOffset}`)).json();
  assert.equal(first.items.length, 1); assert.notEqual(first.items[0].subject, second.items[0].subject);
  assert.equal(second.nextOffset, null);
});

test('admin audit is required before access, stores minimal metadata and prunes beyond 30 days', async () => {
  const env = await environment();
  env.sqlite.prepare('INSERT INTO pilot_admin_audit VALUES (?,?,?,?,?,?)').run('old', issuer, 'operator', 'users', '2026-01-01T00:00:00Z', crypto.randomUUID());
  await call(env, 'checks');
  const audit = env.sqlite.prepare('SELECT * FROM pilot_admin_audit').all();
  assert.equal(audit.length, 1); assert.equal(audit[0].action, 'checks'); assert.equal(audit[0].subject, 'operator');
  env.sqlite.exec('DROP TABLE pilot_admin_audit');
  const failed = await call(env, 'users');
  assert.equal(failed.status, 503); assert.deepEqual(await failed.json(), { status: 'admin_unavailable' });
});

test('structured logs never serialize unapproved fields or arbitrary event names', () => {
  const lines = [];
  operationalLog('http_request', { requestId: crypto.randomUUID(), httpStatus: 503, route: 'admin', outcome: 'error', durationMs: 12.6,
    email: 'PRIVATE@example.com', credentials: 'SECRET', error: new Error('SENSITIVE'), url: 'https://private/?password=secret' }, line => lines.push(line));
  operationalLog('SENSITIVE_EVENT', {}, line => lines.push(line));
  operationalLog('admin_access', { requestId: 'SECRET', route: 'SECRET', outcome: 'SECRET' }, line => lines.push(line));
  assert.equal(lines.length, 2); assert.doesNotMatch(lines.join('\n'), /PRIVATE|SECRET|SENSITIVE|password|email|credentials|url/);
  assert.deepEqual(JSON.parse(lines[1]), { version: 1, event: 'admin_access', outcome: 'error' });
  assert.equal(JSON.parse(lines[0]).durationMs, 13);
});

test('Worker routes keep disabled admin hidden, protect assets and return safe request correlation', async () => {
  const records = []; const original = console.log;
  console.log = line => records.push(JSON.parse(line));
  try {
    const env = await environment();
    const shell = await worker.fetch(new Request(`${origin}/admin`), env);
    assert.equal(shell.status, 200);
    assert.match(shell.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
    assert.doesNotMatch(await shell.text(), /one@example.com|SENSITIVE_STUDENT_WORK|SENSITIVE_CREDENTIAL/);
    assert.equal((await worker.fetch(new Request(`${origin}/admin`), { ...env, ADMIN_ENABLED: undefined })).status, 404);
    const denied = await worker.fetch(new Request(`${origin}/api/admin/users?secret=SENSITIVE_CREDENTIAL`), env);
    assert.equal(denied.status, 401);
    assert.match(denied.headers.get('X-Request-ID'), /^[a-f0-9-]{36}$/);
    assert.equal(records.at(-1).requestId, denied.headers.get('X-Request-ID'));
    assert.doesNotMatch(JSON.stringify(records), /secret|SENSITIVE|example.com|\/api\//);
  } finally { console.log = original; }
});
