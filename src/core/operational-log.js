const events = new Set(['http_request', 'hosted_schedule', 'source_runner', 'email_runner', 'admin_access']);
const outcomes = new Set(['ok', 'attention', 'idle', 'denied', 'error']);

// Deliberate field allowlist. Never pass errors, requests, URLs, headers, portal
// payloads, addresses, credentials or student data through a generic serializer.
export function operationalLog(event, fields = {}, write = line => console.log(line)) {
  if (!events.has(event)) return;
  const record = { version: 1, event, outcome: outcomes.has(fields.outcome) ? fields.outcome : 'error' };
  if (/^[a-f0-9-]{36}$/.test(fields.requestId ?? '')) record.requestId = fields.requestId;
  if (Number.isInteger(fields.httpStatus) && fields.httpStatus >= 100 && fields.httpStatus <= 599) record.httpStatus = fields.httpStatus;
  if (Number.isFinite(fields.durationMs) && fields.durationMs >= 0) record.durationMs = Math.round(fields.durationMs);
  if (['admin', 'parent', 'collection', 'discovery', 'delivery', 'status', 'asset', 'other'].includes(fields.route)) record.route = fields.route;
  write(JSON.stringify(record));
}

// Only successful completion or idle work is healthy. Unknown runner states
// require attention rather than silently turning into a successful event.
export function runnerOutcome(status) {
  if (status === 'idle') return 'idle';
  if (['recorded', 'sent'].includes(status)) return 'ok';
  return 'attention';
}

export function httpOutcome(status) {
  if (status >= 500) return 'error';
  if (status >= 400) return 'denied';
  return 'ok';
}
