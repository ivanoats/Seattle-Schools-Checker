// Static shell only. Authorization and all operational reads are server-side.
export const adminHtml = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Operations · School check-in</title><link rel="stylesheet" href="/admin.css">
<script src="/admin.js" defer></script></head><body>
<a class="skip" href="#main">Skip to operations</a>
<header><a class="brand" href="/app">School check-in</a><a href="/cdn-cgi/access/logout">Sign out</a></header>
<main id="main"><div class="title"><div><p class="eyebrow">Administration · Read only</p><h1>Operations</h1>
<p class="intro">Account health, school checks and report delivery in one place.</p></div>
<button id="refresh-all" type="button" hidden>Refresh overview</button></div>
<p id="admin-status" role="status" aria-live="polite">Verifying administrator access…</p>
<div id="admin-content" hidden>
<section aria-labelledby="overview-heading"><h2 id="overview-heading">At a glance</h2>
<p id="overview-time" class="muted"></p><p id="overview-status" role="status" aria-live="polite"></p>
<div id="counts" class="counts"></div><div id="latest-checks" class="provider-summary"></div></section>
<aside class="notice"><strong>Operational records only.</strong> School records, passwords and portal sessions are not displayed here. A successful check does not guarantee complete portal coverage. Email “sent” means SES accepted it, not that it reached an inbox.</aside>
<div id="family-filter" class="filter" hidden><span id="family-label"></span><button id="clear-filter" type="button">Show all families</button></div>
<nav aria-label="Operational views" id="admin-nav"></nav>
<div id="admin-views"></div>
</div></main></body></html>`;

export const adminCss = `
:root{font-family:"Avenir Next",Avenir,"Segoe UI",sans-serif;color:#17334c;background:#f1f5f8;line-height:1.55;color-scheme:light}
*{box-sizing:border-box}body{margin:0}header{display:flex;justify-content:space-between;gap:1rem;padding:1rem max(1rem,calc((100vw - 74rem)/2));background:#17334c;color:white}
header a{color:white}.brand{font-weight:750;text-decoration:none}a{color:#145b84;text-underline-offset:.2em}
main{max-width:74rem;margin:auto;padding:2.2rem 1.25rem 4rem}.title{display:flex;justify-content:space-between;align-items:center;gap:1rem}
.eyebrow{font-size:.82rem;font-weight:750;letter-spacing:.08em;text-transform:uppercase;color:#4b6479;margin:0}h1{font-size:clamp(2.3rem,5vw,3.4rem);letter-spacing:-.04em;line-height:1.1;margin:.5rem 0}h2{font-size:1.35rem;margin:0}h3{font-size:1rem;margin:0}.intro{color:#4b6479;margin:.6rem 0 1.3rem}.muted{color:#50677b;font-size:.9rem}
button{font:inherit;min-height:2.8rem;padding:.55rem .9rem;border:1px solid #698092;border-radius:.35rem;background:white;color:#17334c;cursor:pointer;max-width:100%}button:hover{background:#e7eff5}button:disabled{opacity:.6;cursor:default}
:focus-visible{outline:3px solid #9f6200;outline-offset:3px}.skip{position:absolute;top:-5rem;background:white;padding:1rem;z-index:2}.skip:focus{top:0}
#admin-status{font-weight:650}.counts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.75rem}.count{background:white;border:1px solid #d1dce5;border-radius:.4rem;padding:1rem}.count strong{display:block;font-size:2rem;line-height:1.15}.count span{color:#50677b;font-size:.88rem}
.provider-summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.75rem;margin:1rem 0}.provider{padding:.8rem 1rem;border-left:3px solid #6a91a9;background:#e5edf3}.provider p{margin:.25rem 0;font-size:.9rem}
.notice{padding:1rem;border:1px solid #c4d4df;background:#e9f0f5;border-radius:.35rem;margin:1.25rem 0;font-size:.92rem}.filter{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.7rem 1rem;background:#fff4d9;border:1px solid #ddc27e;margin-bottom:1rem}.filter span{overflow-wrap:anywhere}
#admin-nav{display:flex;gap:.4rem;flex-wrap:wrap;margin:1.5rem 0 1rem}#admin-nav button[aria-current="page"]{background:#17334c;color:white;border-color:#17334c}
.section-head{display:flex;justify-content:space-between;align-items:center;gap:1rem}.view{background:white;padding:1.25rem;border:1px solid #d1dce5;border-radius:.4rem}.view-status{margin:.6rem 0 1rem;min-height:1.4em;font-size:.92rem}.error{color:#8a2e1a}.records{display:grid;gap:.8rem}.record{border-top:1px solid #d6e1e8;padding-top:.8rem}.record-head{display:flex;gap:.6rem;align-items:flex-start;justify-content:space-between}.record-head h3{overflow-wrap:anywhere}.badge{font-size:.8rem;font-weight:700;line-height:1.4;background:#e7eef4;color:#345167;border-radius:.2rem;padding:.2rem .45rem;flex-shrink:0}.badge.attention{background:#fff0d7;color:#765006}.badge.failure{background:#fbe8e3;color:#8a2e1a}.badge.success{background:#e7f2ea;color:#24573b}
dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7rem 1rem;margin:.8rem 0}.field{min-width:0}dt{font-size:.78rem;font-weight:700;color:#50677b}dd{margin:.1rem 0 0;font-size:.92rem;overflow-wrap:anywhere}.mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.8rem}.record button{font-size:.9rem}.pager{display:flex;justify-content:space-between;align-items:center;gap:.6rem;margin-top:1.25rem;padding-top:1rem;border-top:1px solid #d6e1e8}.pager span{font-size:.9rem;color:#50677b}.empty{padding:1rem 0;color:#50677b}[hidden]{display:none!important}
@media(max-width:43rem){main{padding:1.5rem 1rem 3rem}.title{display:block}.title>button{margin-bottom:.5rem}.counts{grid-template-columns:repeat(2,minmax(0,1fr))}.count{padding:.8rem}.count strong{font-size:1.7rem}.provider-summary{grid-template-columns:1fr}dl{grid-template-columns:repeat(2,minmax(0,1fr))}.view{padding:1rem}.section-head{align-items:flex-start}.filter{display:block}.filter button{margin-top:.6rem}.pager{flex-wrap:wrap}.record-head{flex-wrap:wrap}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
`;

export function adminClient() {
  const byId = id => document.getElementById(id);
  const textNode = (tag, text, parent, className = '') => {
    const element = document.createElement(tag); element.textContent = text;
    if (className) element.className = className;
    parent?.append(element); return element;
  };
  const labels = { users: 'Users', connections: 'Connections', checks: 'Check history', deliveries: 'Email delivery', audit: 'Admin access history' };
  const states = new Map(); let active = 'users'; let familyId = ''; let authorized = false; let overviewVersion = 0;
  const date = value => {
    if (!value) return 'Not available';
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? 'Not available' : `${parsed.toLocaleString('en-US', {
      timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short',
    })} Seattle`;
  };
  const words = value => value ? String(value).replaceAll('_', ' ') : 'Not available';
  function deny(code) {
    authorized = false; overviewVersion++;
    byId('admin-content').hidden = true; byId('refresh-all').hidden = true;
    byId('counts').replaceChildren(); byId('latest-checks').replaceChildren();
    for (const view of states.values()) { view.version++; view.records.replaceChildren(); }
    byId('admin-status').textContent = code === 401
      ? 'Your sign-in has expired. Sign in again to open administration.'
      : 'Administrator access is required. A family account does not grant access to this dashboard.';
  }
  function reportFailure() {
    byId('admin-status').textContent = 'Administration is unavailable. Please refresh.';
  }
  async function api(path) {
    const response = await fetch(`/api/admin/${path}`, { method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    if (response.status === 401 || response.status === 403) { deny(response.status); throw new Error('access_denied'); }
    if (!response.ok) throw new Error('read_unavailable');
    return response.json();
  }
  function badge(value, parent) {
    let type = '';
    if (['ok', 'ready', 'sent', 'active'].includes(value)) type = 'success';
    else if (['failed', 'unavailable', 'unknown'].includes(value)) type = 'failure';
    else if (['attention', 'waiting', 'retry', 'queued', 'running', 'discovering'].includes(value)) type = 'attention';
    textNode('span', value === 'sent' ? 'SES accepted' : words(value), parent, `badge ${type}`);
  }
  function field(parent, label, value, mono = false) {
    const holder = textNode('div', '', parent, 'field'); textNode('dt', label, holder);
    textNode('dd', value ?? 'Not available', holder, mono ? 'mono' : '');
  }
  const providerName = item => item.provider === 'source' ? 'The Source' : 'Schoology';
  const titles = { users: item => item.email, connections: providerName, audit: item => words(item.action) };
  const statuses = { users: item => item.revokedAt ? 'revoked' : 'active', audit: () => 'read only' };
  const detailRenderers = {
    users(item, details, card) {
      field(details, 'Children', item.childCount ?? 'Unknown'); field(details, 'Joined', date(item.createdAt));
      if (item.revokedAt) field(details, 'Revoked', date(item.revokedAt));
      const button = textNode('button', 'View this family', card); button.type = 'button';
      button.addEventListener('click', () => setFamily(item.familyId));
    },
    connections(item, details) {
      field(details, 'Updated', date(item.updatedAt)); field(details, 'Last attempt', date(item.lastAttemptAt));
      field(details, 'Last verified', date(item.lastVerifiedAt)); field(details, 'Reason', words(item.reason)); field(details, 'Connection', item.id, true);
    },
    checks(item, details) {
      field(details, 'Portal', providerName(item)); field(details, 'Attempted', date(item.attemptedAt));
      field(details, 'Verified', date(item.observedAt)); field(details, 'Runner', item.runner); field(details, 'Reason', words(item.reason)); field(details, 'Run', item.runId, true);
    },
    deliveries(item, details) {
      field(details, 'Report date', item.date); field(details, 'Updated', date(item.updatedAt)); field(details, 'Attempts', item.attempts ?? 'Unknown');
      field(details, 'Reason', words(item.reason)); if (item.messageId) field(details, 'SES message ID', item.messageId, true);
    },
    audit(item, details) {
      field(details, 'When', date(item.createdAt)); field(details, 'Request', item.requestId, true); field(details, 'Event', item.id, true);
    },
  };
  function record(kind, item, parent) {
    const card = textNode('article', '', parent, 'record');
    const head = textNode('div', '', card, 'record-head');
    const title = titles[kind]?.(item) ?? (item.childName || 'Child name unavailable');
    textNode('h3', title, head);
    badge(statuses[kind]?.(item) ?? (item.status || item.state), head);
    const details = textNode('dl', '', card);
    if (kind !== 'audit') field(details, 'Family', item.familyId, true);
    detailRenderers[kind](item, details, card);
  }
  async function overview() {
    const version = ++overviewVersion; byId('refresh-all').disabled = true;
    byId('overview-status').textContent = 'Loading overview…';
    try {
      const data = await api('overview'); if (!authorized || version !== overviewVersion) return;
      byId('counts').replaceChildren(); byId('latest-checks').replaceChildren();
      const countLabels = { users: 'Users', families: 'Families', children: 'Children', attentionConnections: 'Connections needing attention',
        queuedJobs: 'Queued jobs', runningJobs: 'Running jobs', failedChecks24h: 'Failed checks · 24 hours', deliveryIssues7d: 'Delivery issues · 7 days' };
      for (const [key, label] of Object.entries(countLabels)) {
        const card = textNode('div', '', byId('counts'), 'count'); textNode('strong', data.counts?.[key] ?? 'Unknown', card); textNode('span', label, card);
      }
      for (const provider of data.latestChecks ?? []) {
        const card = textNode('div', '', byId('latest-checks'), 'provider');
        textNode('h3', provider.provider === 'source' ? 'The Source' : 'Schoology', card);
        textNode('p', `Last attempt: ${date(provider.lastAttemptAt)}`, card); textNode('p', `Last verified: ${date(provider.lastVerifiedAt)}`, card);
      }
      byId('overview-time').textContent = `All families · Snapshot ${date(data.asOf)}`;
      byId('overview-status').textContent = '';
    } catch (error) {
      if (authorized && version === overviewVersion && error.message !== 'access_denied') {
        byId('overview-status').textContent = 'Overview could not be refreshed. Any displayed totals are from the previous snapshot.';
      }
    } finally { if (version === overviewVersion) byId('refresh-all').disabled = false; }
  }
  async function load(kind, offset = 0) {
    const view = states.get(kind); const version = ++view.version; const filter = kind === 'audit' ? '' : familyId;
    view.refresh.disabled = view.next.disabled = view.previous.disabled = true;
    view.status.classList.remove('error'); view.status.textContent = 'Loading saved records…';
    try {
      const query = new URLSearchParams({ limit: '25', offset: String(offset) });
      if (filter) query.set('familyId', filter);
      const data = await api(`${kind}?${query}`);
      if (!authorized || version !== view.version || filter !== (kind === 'audit' ? '' : familyId)) return;
      view.records.replaceChildren(); view.offset = offset; view.nextOffset = data.nextOffset;
      for (const item of data.items) record(kind, item, view.records);
      if (!data.items.length) textNode('p', 'No records in this view. An empty list does not establish that school data is complete.', view.records, 'empty');
      view.status.textContent = `Snapshot ${date(data.asOf)}`;
      view.page.textContent = data.items.length ? `Records ${offset + 1}–${offset + data.items.length}` : 'No records';
      view.loaded = true;
    } catch (error) {
      if (authorized && version === view.version && error.message !== 'access_denied') {
        view.records.replaceChildren(); view.loaded = false; view.page.textContent = '';
        view.status.textContent = 'These records are unavailable. Try refreshing this view.'; view.status.classList.add('error'); view.nextOffset = null;
      }
    } finally {
      if (authorized && version === view.version) {
        view.refresh.disabled = false; view.previous.disabled = view.offset === 0; view.next.disabled = view.nextOffset === null || view.nextOffset === undefined;
      }
    }
  }
  function select(kind) {
    active = kind;
    byId('family-filter').hidden = !familyId || kind === 'audit';
    for (const [key, view] of states) {
      view.section.hidden = key !== kind;
      if (key === kind) view.button.setAttribute('aria-current', 'page'); else view.button.removeAttribute('aria-current');
    }
    if (!states.get(kind).loaded) load(kind).catch(reportFailure);
  }
  function setFamily(value) {
    familyId = value || ''; byId('family-filter').hidden = !familyId || active === 'audit';
    byId('family-label').textContent = `Showing family ${familyId}`;
    for (const view of states.values()) {
      view.version++; view.loaded = false; view.offset = 0; view.nextOffset = null; view.records.replaceChildren(); view.page.textContent = ''; view.status.textContent = '';
    }
    load(active).catch(reportFailure);
  }
  function setup() {
    for (const [key, label] of Object.entries(labels)) {
      const button = textNode('button', label, byId('admin-nav')); button.type = 'button';
      const section = textNode('section', '', byId('admin-views'), 'view'); section.id = `view-${key}`; section.hidden = true;
      const head = textNode('div', '', section, 'section-head'); const heading = textNode('h2', label, head); heading.id = `heading-${key}`;
      section.setAttribute('aria-labelledby', heading.id); button.setAttribute('aria-controls', section.id);
      const refresh = textNode('button', 'Refresh view', head); refresh.type = 'button'; refresh.setAttribute('aria-label', `Refresh ${label.toLowerCase()}`);
      if (key === 'audit') textNode('p', 'Global history across all families. The family filter does not apply.', section, 'muted');
      const status = textNode('p', '', section, 'view-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
      const records = textNode('div', '', section, 'records'); const pager = textNode('div', '', section, 'pager');
      const previous = textNode('button', 'Previous', pager); previous.type = 'button'; previous.disabled = true;
      const page = textNode('span', '', pager); const next = textNode('button', 'Next', pager); next.type = 'button'; next.disabled = true;
      const view = { section, button, refresh, status, records, previous, next, page, version: 0, offset: 0, nextOffset: null, loaded: false }; states.set(key, view);
      button.addEventListener('click', () => select(key)); refresh.addEventListener('click', () => load(key, view.offset));
      previous.addEventListener('click', () => load(key, Math.max(0, view.offset - 25))); next.addEventListener('click', () => { if (view.nextOffset !== null) load(key, view.nextOffset).catch(reportFailure); });
    }
    byId('clear-filter').addEventListener('click', () => setFamily('')); byId('refresh-all').addEventListener('click', () => { overview().catch(reportFailure); });
  }
  async function start() {
    setup();
    try {
      const session = await api('session');
      if (session.status !== 'ok' || session.readOnly !== true) throw new Error('read_unavailable');
      authorized = true; byId('admin-content').hidden = false; byId('refresh-all').hidden = false;
      byId('admin-status').textContent = 'Administrator access verified. This dashboard cannot change accounts or send reports.';
      select('users'); await overview();
    } catch (error) {
      if (error.message !== 'access_denied') byId('admin-status').textContent = 'Administration is unavailable. Check your sign-in and try refreshing.';
    }
  }
  start().catch(reportFailure);
}
