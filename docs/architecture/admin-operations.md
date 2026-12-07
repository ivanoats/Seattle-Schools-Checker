# Read-only admin operations

The dashboard at `/admin` requires Cloudflare Access sign-in and an explicit app
grant. Parent membership, the invitation token and infrastructure ownership do
not grant access automatically.

## Views

| View | Scope |
| --- | --- |
| Overview | Counts, connection issues, failures and verification times |
| Users | Member emails, family IDs, child counts, family revocation |
| Connections | Status and verification times for the current revision |
| Check history | Provider, runner, child, status, reason and times |
| Email delivery | Date, attempts, state, reason and SES message ID |
| Admin access history | Global read actions, times and request IDs |

Overview counts and access audit are global. Other lists support a family filter.
Lists default to 25 records, cap at 100 per request and offset 10,000. Refresh for
a new snapshot. Empty or failed views do not establish complete portal coverage.

## Enable and grant access

1. Apply `worker/migrations/0010_admin_observability.sql` using the existing D1
   migration procedure. Never copy school credentials into an admin query.
2. Identify the intended operator's verified Access issuer, subject and normalized
   email. Match the member to the person before granting access. Keep actual
   identity values out of source control.
3. Insert the reviewed values using bound parameters:

   ```sql
   INSERT INTO pilot_admins (issuer,subject,email,granted_at)
   VALUES (?,?,?,?);
   ```

4. Set the `ADMIN_ENABLED` Worker secret to `true` and deploy the reviewed Worker.
   Ensure Access protects `/admin` and `/api/admin/*` as well as family paths.
   Server-side JWT verification is still required on every data request.
5. Verify the granted account can read metadata on a phone and an ordinary parent
   is denied. Match an admin response's `X-Request-ID` with its audit and custom
   logs. Do not test by sending a report.

Revoke immediately with an operator query binding issuer and subject:

```sql
UPDATE pilot_admins SET revoked_at=? WHERE issuer=? AND subject=?;
```

The next API request is denied and the client clears displayed records. An
already-rendered page cannot be recalled until it requests data again. Disabling
`ADMIN_ENABLED` removes admin routes without affecting family access.

## Structured logs

Custom-log configuration is in `worker/cloudflare.config.ts`. Invocation logs are
disabled and query strings redacted. Fields are allowlisted in
`src/core/operational-log.js`; never log error objects or portal results. HTTP
events contain a coarse route category, status, duration, outcome and generated
request ID. Audit rows older than 30 days are pruned on the next authorized read.
Cloudflare log retention follows account plan/settings; verify it at rollout.

Source and SES programs preserve stdout status and add structured stderr events.
On an updated AWS host, inspect `journalctl -u source-discovery.service` and
`journalctl -u report-delivery.service`. This change does not configure CloudWatch
forwarding or expose raw logs through the admin API.

“Sent” means SES accepted a message. An `unknown` outcome may already have sent;
never resend automatically. The dashboard has no send, retry, collection,
invitation, account-editing or admin-grant controls.
