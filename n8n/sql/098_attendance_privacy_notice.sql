BEGIN;
CREATE TABLE IF NOT EXISTS tbs_attendance_consents(
 user_id text NOT NULL,
 version integer NOT NULL,
 account_id text,
 accepted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(user_id,version)
);
ALTER TABLE tbs_attendance_settings ADD COLUMN IF NOT EXISTS notice_version integer NOT NULL DEFAULT 1 CHECK(notice_version>0);

CREATE OR REPLACE FUNCTION tbs_attendance_consented_at(uid text) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT c.accepted_at FROM tbs_attendance_consents c JOIN tbs_attendance_settings s ON s.singleton AND c.version=s.notice_version WHERE c.user_id=uid;
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_attendance_employee_before_consent(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_attendance_employee(text,jsonb) RENAME TO tbs_attendance_employee_before_consent;
 END IF;
 IF to_regprocedure('tbs_attendance_admin_people_before_consent()') IS NULL THEN
  ALTER FUNCTION tbs_attendance_admin_people() RENAME TO tbs_attendance_admin_people_before_consent;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_attendance_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text:=tbs_resolve_employee(payload->>'accountId'); r jsonb; BEGIN
 IF operation='attendance-consent' THEN
  r:=tbs_attendance_employee_before_consent('attendance-state',payload);
  IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
  IF NOT COALESCE((r->>'member')::boolean,false) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Clock-in is not open for your account.');
  END IF;
  INSERT INTO tbs_attendance_consents(user_id,version,account_id)
   SELECT uid,s.notice_version,payload->>'accountId' FROM tbs_attendance_settings s WHERE s.singleton
   ON CONFLICT(user_id,version) DO NOTHING;
  operation:='attendance-state';
 ELSIF operation IN ('attendance-in','attendance-out') AND tbs_attendance_consented_at(uid) IS NULL
  AND COALESCE((SELECT enabled FROM tbs_attendance_settings WHERE singleton),false) AND tbs_attendance_member(uid) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',428,'error','Read and accept the privacy notice before you clock in.');
 END IF;
 r:=tbs_attendance_employee_before_consent(operation,payload);
 IF r ? 'eligible' THEN r:=r||jsonb_build_object('consented',tbs_attendance_consented_at(uid) IS NOT NULL); END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_attendance_admin_people() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT COALESCE(jsonb_agg(t.p||jsonb_build_object('consentedAt',tbs_attendance_consented_at(t.p->>'id')) ORDER BY t.n),'[]'::jsonb)
 FROM jsonb_array_elements(tbs_attendance_admin_people_before_consent()) WITH ORDINALITY AS t(p,n);
$$;
COMMIT;
