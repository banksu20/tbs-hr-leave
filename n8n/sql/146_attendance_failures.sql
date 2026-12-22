BEGIN;
CREATE TABLE IF NOT EXISTS tbs_attendance_failures(
 id bigserial PRIMARY KEY,
 user_id text,
 account_id text,
 action text NOT NULL,
 stage text NOT NULL,
 status integer,
 reason text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tbs_attendance_failures_created ON tbs_attendance_failures(created_at);
CREATE INDEX IF NOT EXISTS tbs_attendance_failures_user ON tbs_attendance_failures(user_id,created_at);

DO $$ BEGIN
 IF to_regprocedure('tbs_attendance_employee_before_failures(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_attendance_employee(text,jsonb) RENAME TO tbs_attendance_employee_before_failures;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_attendance_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text; acct text:=left(payload->>'accountId',64); BEGIN
 IF operation<>'attendance-failed' THEN RETURN tbs_attendance_employee_before_failures(operation,payload); END IF;
 IF acct IS NULL OR COALESCE(payload->>'for','') NOT IN ('in','out') OR COALESCE(payload->>'stage','') NOT IN ('photo','location','saving','reload','server') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the details and try again.');
 END IF;
 uid:=tbs_resolve_employee(acct);
 DELETE FROM tbs_attendance_failures WHERE created_at<now()-interval '90 days';
 IF (SELECT count(*) FROM tbs_attendance_failures WHERE account_id=acct AND created_at>now()-interval '1 day')<50 THEN
  INSERT INTO tbs_attendance_failures(user_id,account_id,action,stage,status,reason)
  VALUES(uid,acct,payload->>'for',payload->>'stage',CASE WHEN payload->>'status' ~ '^\d{1,3}$' THEN (payload->>'status')::integer END,left(payload->>'reason',300));
 END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
COMMIT;
