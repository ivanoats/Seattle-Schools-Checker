# Seattle Source checker architecture

See [web pilot status](web-pilot-status.md) for the invitation, membership and
dashboard implementation history.

The checker reads school records through existing parent accounts and turns
changes into private reports. The hosted pilot runs Source on AWS Oregon and
Schoology on Cloudflare Browser Run, with a phone/browser dashboard, multiple
children and separate family accounts. Collection and email delivery schedules
are separate; see the delivery policy and operational runbooks below. Earlier
architecture documents retain the history of the local implementation.

- [Current architecture and C4 views](current.md)
- [Architecture description language (ADL)](system.adl.json)
- [Quality attribute assessment](quality.md)
- [Cloudflare architecture and migration plan](cloudflare.md)
- [Decision records](adr/README.md)
- [Plan review and proposed resequencing](plan-review.md)

The ADL is a lightweight JSON architecture model. It describes system
boundaries, components, relationships, and active integrations. C4 diagrams
are maintained alongside it in Markdown. Decision records distinguish
accepted scope from proposed implementation choices.

- [Recurring hosted school checks](recurring-hosted-checks.md): weekday scheduling, confirmed children, isolated runners and retained observations.

- [Per-child report recipients](report-recipients.md): private editable email lists and the current delivery limitation.

- [Read-only admin operations](admin-operations.md): explicit grants, metadata views, audit and structured logging.
