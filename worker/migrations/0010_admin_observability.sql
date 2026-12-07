-- No default administrator. Grants are operator-managed, never client-editable.
CREATE TABLE pilot_admins (
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  email TEXT NOT NULL,
  granted_at TEXT NOT NULL,
  revoked_at TEXT,
  PRIMARY KEY (issuer, subject)
);

-- Operational access audit only: no school records, credentials or email bodies.
CREATE TABLE pilot_admin_audit (
  id TEXT PRIMARY KEY,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL,
  request_id TEXT NOT NULL
);
CREATE INDEX pilot_admin_audit_time ON pilot_admin_audit(created_at DESC, id);
CREATE INDEX provider_checks_operations ON provider_checks(attempted_at DESC,run_id,child_id,provider);
