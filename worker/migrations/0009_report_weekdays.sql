-- Optional organizer-managed schedules, scoped to one confirmed child.
-- Days use SQLite %w: Sunday=0 through Saturday=6. The delivery check_date
-- already represents America/Los_Angeles, so this gate is DST-independent.
-- No row preserves the existing weekday policy. Never rewrite delivery history.
CREATE TABLE IF NOT EXISTS pilot_report_weekdays (
  family_id TEXT NOT NULL,
  child_id TEXT NOT NULL,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  PRIMARY KEY (family_id, child_id, weekday),
  FOREIGN KEY (family_id, child_id) REFERENCES pilot_children(family_id, id)
);

-- Both Worker mail and SES-pull must acquire this INSERT/UPSERT claim before
-- sending. Ignore disallowed dates before either an insert or conflict update;
-- this also prevents a pending retry from bypassing a changed schedule.
CREATE TRIGGER IF NOT EXISTS pilot_report_weekday_gate
BEFORE INSERT ON pilot_report_deliveries
WHEN EXISTS (SELECT 1 FROM pilot_report_weekdays w
             WHERE w.family_id=NEW.family_id AND w.child_id=NEW.child_id)
 AND NOT EXISTS (SELECT 1 FROM pilot_report_weekdays w
                 WHERE w.family_id=NEW.family_id AND w.child_id=NEW.child_id
                   AND w.weekday=CAST(strftime('%w',NEW.check_date) AS INTEGER))
BEGIN
  SELECT RAISE(IGNORE);
END;
