# ADR 0007 — Separate read-only administration from family access

**Status** Accepted for implementation. Production enablement requires an
explicit grant and deployment verification.

**Recorded** December 6, 2026.

## Context

The pilot isolates family dashboards. Operators currently use D1 queries and
service journals to diagnose connection problems, stale checks and email delivery.
That workflow is difficult on a phone. Troubleshooting must not expose portal
credentials, browser sessions, student work or report bodies.

## Decision

Serve a responsive `/admin` shell and GET-only `/api/admin/` endpoints from the
existing Worker. Every data request independently verifies the Cloudflare Access
JWT signature, issuer, audience, expiration, subject and email. Then require an
unrevoked `pilot_admins` grant matching issuer, subject and email.
`ADMIN_ENABLED` is a separate deployment switch. Neither parent membership nor
`PILOT_ADMIN_TOKEN` grants administrative read access. There is no default admin
and no browser-accessible grant/revoke endpoint.

Show registered users, family IDs, connection health, check history and delivery
metadata. Queries use explicit projections, bound filters and bounded pagination;
they never select credentials, connection mappings, job payloads or observation
JSON. Child names are joined by both family and child ID. Null verification times
remain unknown. SES acceptance is not inbox delivery. Dashboard reads do not
collect portal data or send reports.

Persist an audit record before returning an authorized read: opaque admin subject,
issuer, action, timestamp and generated request ID. Fail closed when authorization
or audit storage is unavailable. Audit rows older than 30 days are pruned on the
next authorized read; this is not a separate timed deletion job. The audit UI
omits actor identity, which remains in restricted D1 for investigation.

Emit allowlisted JSON events for HTTP requests, scheduling and AWS runner outcomes.
A generated request ID correlates responses, audit and Worker logs. Application
log fields exclude URLs, queries, headers, identities, credentials, exceptions,
school payloads and recipient lists. Cloudflare configuration enables persisted
custom logs, disables automatic invocation logs and redacts query strings.
Platform metadata and retention still depend on Cloudflare settings; this is not
a guarantee that the provider retains no request metadata. AWS structured events
go to stderr/service journals. CloudWatch forwarding is outside this change.

```mermaid
flowchart LR
  Admin[Administrator phone or browser] --> Access[Cloudflare Access]
  Access --> API[Worker admin API]
  API --> Grant[D1 explicit admin grant]
  Grant --> Audit[D1 access audit]
  Audit --> Projection[Bounded metadata projections]
  Projection --> UI[Read-only operations view]
  API --> Logs[Structured operational logs]
  Parent[Family session] --> Family[Existing family API]
```

The read use cases and identity boundary live in `admin.js`; the browser presenter
is `admin-ui.js`. The pure field-allowlisting logger lives in the portable core.
D1 and Cloudflare Access are infrastructure adapters. A separate read surface
avoids expanding family endpoints with a client-selectable role.

## Alternatives and consequences

Infrastructure consoles remain useful for detailed logs but do not provide a
mobile support workflow. Reusing a shared invitation bearer token in a browser
would expose privileged credentials. Making every parent an admin breaks family
isolation. A second identity provider is unnecessary while Access verifies sign-in.

This version cannot invite users, reset connections, edit recipients/schedules,
run collection, resend mail or impersonate a family. Grants are organizer-managed.
Offset pagination is bounded to 10,000 rows and may shift when new events arrive;
it is a recent operational view, not an export. The dashboard is not a raw-log
explorer or alerting system. Admins can see parent emails and child names, so
access must remain narrow and revocable.

## Validation and rollout

Apply migration `0010_admin_observability.sql`, configure the reviewed identity
grant and enable `ADMIN_ENABLED`. Deploy the Worker. Source/SES hosts require their
normal code update to emit the new stderr events; no credential rotation is needed.
Verify the deployed Access application protects admin paths. Test an administrator
and an ordinary parent, denial after revocation, metadata-only responses, audit
records and searchable sanitized logs. Synthetic tests cover forged tokens,
identity mismatch, denial by default, revocation, read-only methods, audit failure,
overlapping child IDs, pagination, filters and log redaction. Browser tests cover
phone/desktop layout, failed reads and clearing displayed data after access expiry.

Rollback by disabling `ADMIN_ENABLED` or revoking the grant. Leave family routes
and collection/delivery schedules in place. Never automatically replay an unknown
email while diagnosing an incident.

See [the admin operations runbook](../admin-operations.md).
