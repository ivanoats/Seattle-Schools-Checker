// Synthetic browser checks only. No school portal, AWS or email service is contacted.
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { adminHtml, adminCss, adminClient } from '../src/cloudflare/admin-ui.js';

const origin = 'https://pilot.example';
const stamp = '2026-12-07T01:05:00.000Z';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const preview = await mkdtemp(join(tmpdir(), 'school-admin-preview-'));
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  const requests = []; let mode = 'normal'; let delayedUsers = null; let releaseUsers = null;
  const data = {
    users: [{ subject: 'parent-one', email: 'a-long-guardian-address+pilot@example.com', familyId: 'family-one', createdAt: stamp, revokedAt: null, childCount: 2 }],
    connections: [{ id: 'connection-one', familyId: 'family-one', provider: 'source', status: 'attention', reason: 'sign_in_needs_attention', updatedAt: stamp, lastAttemptAt: stamp, lastVerifiedAt: null }],
    checks: [{ runId: 'run-one', familyId: 'family-one', childId: 'child-one', childName: 'Synthetic Child', provider: 'source', runner: 'aws-us-west-2', status: 'unavailable', reason: 'sign_in_needs_attention', attemptedAt: stamp, observedAt: null }],
    deliveries: [{ familyId: 'family-one', childId: 'child-one', childName: 'Synthetic Child', date: '2026-12-06', state: 'sent', attempts: 1, updatedAt: stamp, reason: null, messageId: 'synthetic-message-'.repeat(9) }],
    audit: [{ id: 'audit-one', action: 'admin.users.read', createdAt: stamp, requestId: 'request-one' }],
  };
  const assets = {
    '/admin': { contentType: 'text/html', body: adminHtml },
    '/admin.css': { contentType: 'text/css', body: adminCss },
    '/admin.js': { contentType: 'text/javascript', body: `(${adminClient.toString()})();` },
  };
  await page.route('**/*', async route => {
    const request = route.request(); const url = new URL(request.url());
    assert.equal(url.origin, origin, 'no external assets or school portals');
    assert.equal(request.method(), 'GET', 'the dashboard never mutates accounts, settings or records');
    if (assets[url.pathname]) return route.fulfill(assets[url.pathname]);
    assert.ok(url.pathname.startsWith('/api/admin/'));
    assert.equal(request.headers()['x-requested-with'], 'XMLHttpRequest', 'Access must return 401 rather than redirect an expired AJAX session');
    requests.push(url);
    const path = url.pathname.split('/').at(-1);
    if (mode === 'denied' || mode === 'expired') return route.fulfill({ status: mode === 'denied' ? 403 : 401,
      contentType: 'application/json', body: JSON.stringify({ status: 'access_denied' }) });
    if (mode === 'fail-checks' && path === 'checks') return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
    if (path === 'session') return route.fulfill({ json: { status: 'ok', readOnly: true } });
    if (path === 'overview') return route.fulfill({ json: { status: 'ok', asOf: stamp,
      counts: { users: 2, families: 2, children: 3, attentionConnections: 1, queuedJobs: 0, runningJobs: 0, failedChecks24h: 1, deliveryIssues7d: 0 },
      latestChecks: [{ provider: 'source', lastAttemptAt: stamp, lastVerifiedAt: null }, { provider: 'schoology', lastAttemptAt: stamp, lastVerifiedAt: stamp }] } });
    assert.ok(Object.hasOwn(data, path));
    assert.equal(url.searchParams.get('limit'), '25');
    let items = data[path]; let nextOffset = null;
    if (path === 'users' && url.searchParams.get('offset') === '0' && !url.searchParams.has('familyId')) nextOffset = 25;
    if (path === 'users' && url.searchParams.get('offset') === '25') items = [{ ...data.users[0], email: 'second@example.net', familyId: 'family-two' }];
    if (path === 'users' && mode === 'delay-users') { delayedUsers.resolve(); await releaseUsers.promise; }
    return route.fulfill({ json: { status: 'ok', items, nextOffset, asOf: stamp } });
  });
  await page.goto(`${origin}/admin`);
  await page.getByText('Administrator access verified.', { exact: false }).waitFor();
  await page.getByRole('heading', { name: data.users[0].email, exact: true }).waitFor();
  assert.match(await page.locator('#overview-time').innerText(), /Dec 6, 2026.*5:05 PM Seattle/);
  assert.ok(await page.locator('body').evaluate(el => el.scrollWidth <= innerWidth), 'phone viewport must not overflow');
  await page.screenshot({ path: join(preview, 'phone.png'), fullPage: true });
  const users = page.locator('#view-users');
  await users.getByRole('button', { name: 'Next', exact: true }).click();
  await users.getByRole('heading', { name: 'second@example.net', exact: true }).waitFor();
  assert.equal(await users.getByRole('button', { name: 'Next', exact: true }).isDisabled(), true);
  await users.getByRole('button', { name: 'Previous', exact: true }).click();
  await users.getByRole('heading', { name: data.users[0].email, exact: true }).waitFor();
  await users.getByRole('button', { name: 'View this family', exact: true }).click();
  await page.getByText('Showing family family-one', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Connections', exact: true }).click();
  await page.locator('#view-connections').getByRole('heading', { name: 'The Source', exact: true }).waitFor();
  assert.equal(requests.findLast(url => url.pathname.endsWith('/connections')).searchParams.get('familyId'), 'family-one');
  assert.match(await page.locator('#view-connections').innerText(), /Not available/);
  await page.getByRole('button', { name: 'Check history', exact: true }).click();
  await page.locator('#view-checks').getByRole('heading', { name: 'Synthetic Child', exact: true }).waitFor();
  assert.match(await page.locator('#view-checks').innerText(), /unavailable/);
  mode = 'fail-checks';
  await page.getByRole('button', { name: 'Refresh check history', exact: true }).click();
  await page.getByText('These records are unavailable. Try refreshing this view.', { exact: true }).waitFor();
  assert.equal(await page.locator('#view-checks .record').count(), 0, 'failed refresh must not imply current success');
  mode = 'normal';
  await page.getByRole('button', { name: 'Email delivery', exact: true }).click();
  await page.locator('#view-deliveries').getByText('SES accepted', { exact: true }).waitFor();
  assert.match(await page.locator('.notice').innerText(), /not that it reached an inbox/);
  assert.ok(await page.locator('body').evaluate(el => el.scrollWidth <= innerWidth), 'long identifiers must wrap on phones');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: join(preview, 'desktop.png'), fullPage: true });
  await page.getByRole('button', { name: 'Admin access history', exact: true }).click();
  await page.locator('#view-audit').getByText('request-one', { exact: true }).waitFor();
  assert.equal(requests.findLast(url => url.pathname.endsWith('/audit')).searchParams.has('familyId'), false, 'global audit requests must not carry the active family filter');
  assert.equal(await page.locator('#family-filter').isHidden(), true, 'global history cannot show a family-scoped banner');
  await page.getByText('Global history across all families. The family filter does not apply.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Connections', exact: true }).click();
  await page.getByText('Showing family family-one', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Show all families', exact: true }).click();
  // An in-flight response cannot restore another family's rows after filtering.
  await page.getByRole('button', { name: 'Users', exact: true }).click();
  await users.getByRole('heading', { name: data.users[0].email, exact: true }).waitFor();
  delayedUsers = Promise.withResolvers(); releaseUsers = Promise.withResolvers(); mode = 'delay-users';
  await page.getByRole('button', { name: 'Refresh users', exact: true }).click(); await delayedUsers.promise;
  await users.getByRole('button', { name: 'View this family', exact: true }).click();
  mode = 'normal'; releaseUsers.resolve();
  await page.getByText('Showing family family-one', { exact: true }).waitFor();
  await users.getByRole('heading', { name: data.users[0].email, exact: true }).waitFor();
  mode = 'denied';
  await page.getByRole('button', { name: 'Refresh overview', exact: true }).click();
  await page.getByText('Administrator access is required.', { exact: false }).waitFor();
  assert.equal(await page.locator('#admin-content').isHidden(), true);
  assert.equal(await page.locator('.record').count(), 0, 'revocation clears prior rows');
  const before = requests.length; await page.reload();
  await page.getByText('Administrator access is required.', { exact: false }).waitFor();
  assert.deepEqual(requests.slice(before).map(url => url.pathname), ['/api/admin/session'], 'denied users never request operational data');
  mode = 'normal'; await page.reload();
  await users.getByRole('heading', { name: data.users[0].email, exact: true }).waitFor();
  mode = 'expired';
  await page.getByRole('button', { name: 'Refresh overview', exact: true }).click();
  await page.getByText('Your sign-in has expired.', { exact: false }).waitFor();
  assert.equal(await page.locator('#admin-content').isHidden(), true);
  assert.equal(await page.locator('.record').count(), 0, 'expiry during refresh clears previously loaded data');
  await page.reload();
  await page.getByText('Your sign-in has expired.', { exact: false }).waitFor();
  assert.deepEqual(errors, []);
  console.log(`Admin UI passed: read-only requests, access denial/revocation, phone/desktop, pagination, family filters, unavailable reads and request races. Synthetic preview: ${preview}`);
} finally { await browser.close(); }
