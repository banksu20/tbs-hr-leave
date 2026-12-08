BEGIN;
ALTER TABLE tbs_attendance_settings ADD COLUMN IF NOT EXISTS last_purge_date date;

CREATE OR REPLACE FUNCTION tbs_attendance_purge_daily(force boolean DEFAULT false) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE today date:=tbs_bkk_today(); BEGIN
 IF NOT force AND EXISTS(SELECT 1 FROM tbs_attendance_settings WHERE singleton AND last_purge_date>=today) THEN RETURN 0; END IF;
 UPDATE tbs_attendance_settings SET last_purge_date=today WHERE singleton;
 RETURN tbs_attendance_purge();
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_claim_line_batch_before_purge(text)') IS NULL THEN
  ALTER FUNCTION tbs_claim_line_batch(text) RENAME TO tbs_claim_line_batch_before_purge;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_claim_line_batch(channel text) RETURNS SETOF tbs_sync_jobs LANGUAGE plpgsql AS $$
BEGIN
 IF channel IN ('line','email') AND pg_try_advisory_xact_lock(hashtext('tbs_attendance_purge_daily')) THEN
  BEGIN
   PERFORM tbs_attendance_purge_daily();
  EXCEPTION WHEN OTHERS THEN
   RAISE WARNING 'Clock-in clean-up skipped: %',SQLERRM;
  END;
 END IF;
 RETURN QUERY SELECT * FROM tbs_claim_line_batch_before_purge(channel);
END $$;
COMMIT;
