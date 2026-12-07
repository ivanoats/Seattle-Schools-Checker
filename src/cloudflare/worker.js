import { handleAdmin } from './admin.js';
import { adminHtml, adminCss, adminClient } from './admin-ui.js';
import { operationalLog } from '../core/operational-log.js';
import { handleSesRunner } from './ses-runner.js';
import { handleLatestChecks, handleSourceIngest } from './ingest.js';
import { handlePilot, privateHeaders, readBody } from './pilot.js';
import { pilotHtml, pilotCss, pilotClient } from './pilot-ui.js';
import { handleDiscoveryRunner } from './connections.js';
import { runHostedSchedule } from './hosted-schedule.js';
import { handleHostedRunner } from './hosted-checks.js';

async function route(request, env, requestId) {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/api/admin/')) return handleAdmin(request, env, { requestId });
  if (pathname.startsWith('/api/pilot/')) return handlePilot(request, env);
  const emailRunner = /^\/v1\/report-email\/(claim|authorize|complete)$/.exec(pathname);
  if (emailRunner) return handleSesRunner(request, env, emailRunner[1], req => readBody(req, 8192));
  const checkRunner = /^\/v1\/collection\/source\/(claim|complete)$/.exec(pathname);
  if (checkRunner) return handleHostedRunner(request, env, checkRunner[1], req => readBody(req, 1048576));
  const runner = pathname.match(/^\/v1\/discovery\/(source|schoology)\/(claim|complete)$/);
  if (runner) return handleDiscoveryRunner(request, env, runner[1], runner[2], req => readBody(req, 65536));
  const assets = {
    ...(env.ADMIN_ENABLED === 'true' ? {
      '/admin': [adminHtml, 'text/html'], '/admin.css': [adminCss, 'text/css'],
      '/admin.js': [`(${adminClient.toString()})();`, 'text/javascript'],
    } : {}),
    '/app': [pilotHtml, 'text/html'], '/app.css': [pilotCss, 'text/css'],
    '/app.js': [`(${pilotClient.toString()})();`, 'text/javascript'],
  };
  if (request.method === 'GET' && Object.hasOwn(assets, pathname)) {
    const [body, type] = assets[pathname];
    return new Response(body, { headers: { ...privateHeaders, 'Content-Type': `${type}; charset=utf-8`,
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" } });
  }
  if (request.method === 'POST' && pathname === '/v1/ingest/source') return handleSourceIngest(request, env);
  if (request.method === 'GET' && pathname === '/v1/checks/latest') return handleLatestChecks(request, env);
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

function routeLabel(path) {
  if (path.startsWith('/api/admin/')) return 'admin';
  if (path.startsWith('/api/pilot/')) return 'parent';
  if (path.startsWith('/v1/collection/') || path === '/v1/ingest/source') return 'collection';
  if (path.startsWith('/v1/discovery/')) return 'discovery';
  if (path.startsWith('/v1/report-email/')) return 'delivery';
  if (path === '/v1/checks/latest') return 'status';
  if (['/app', '/app.js', '/app.css', '/admin', '/admin.js', '/admin.css'].includes(path)) return 'asset';
  return 'other';
}

export default {
  async fetch(request, env) {
    const requestId = crypto.randomUUID();
    const start = Date.now();
    let response;
    try { response = await route(request, env, requestId); }
    catch { response = Response.json({ status: 'service_unavailable' }, { status: 503, headers: privateHeaders }); }
    operationalLog('http_request', { requestId, route: routeLabel(new URL(request.url).pathname),
      outcome: response.status >= 500 ? 'error' : response.status >= 400 ? 'denied' : 'ok',
      httpStatus: response.status, durationMs: Date.now() - start });
    const headers = new Headers(response.headers); headers.set('X-Request-ID', requestId);
    return new Response(response.body, { status: response.status, headers });
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const start = Date.now();
      try {
        const result = await runHostedSchedule(env);
        operationalLog('hosted_schedule', { outcome: result.status === 'check_failed' ? 'attention' : result.status === 'idle' ? 'idle' : 'ok', durationMs: Date.now() - start });
      } catch {
        operationalLog('hosted_schedule', { outcome: 'error', durationMs: Date.now() - start });
        throw new Error('hosted_schedule_unavailable');
      }
    })());
  },
};
