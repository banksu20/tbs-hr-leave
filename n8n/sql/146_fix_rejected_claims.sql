BEGIN;
DO $$
DECLARE d text; n text;
BEGIN
 IF to_regprocedure('tbs_trip_fix_block_before_rejected(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_fix_block(tbs_trips) RENAME TO tbs_trip_fix_block_before_rejected;
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_rejected(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_rejected;
 END IF;
 d:=pg_get_functiondef('tbs_trip_status_notices()'::regprocedure);
 IF position('fix=' IN d)=0 THEN
  n:=replace(d,'''สอบถาม HR ได้ / Ask HR if you have questions.''',
   '''แก้ไขแล้วส่งใหม่ได้ / Fix it and send it again: https://liff.line.me/2008617589-89gR1Y3Y/travel''||chr(63)||''fix=''||r.id');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_status_notices anchor not found'; END IF;
  EXECUTE n;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_fix_block(t tbs_trips) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN t.status='rejected' THEN
   CASE WHEN t.reopen_count>=3 THEN 'This trip was already corrected 3 times. Please tell accounting what is wrong.' END
  ELSE tbs_trip_fix_block_before_rejected(t) END;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; tid integer; was text; BEGIN
 IF operation<>'travel-reopen' THEN RETURN tbs_travel_employee_before_rejected(operation,payload); END IF;
 IF COALESCE(payload->>'tripId','') !~ '^[0-9]{1,9}$' THEN
  RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Trip not found.');
 END IF;
 tid:=(payload->>'tripId')::integer;
 SELECT status INTO was FROM tbs_trips WHERE id=tid;
 r:=tbs_travel_employee_before_rejected(operation,payload);
 IF was='rejected' AND (r->>'ok') IS DISTINCT FROM 'false' THEN
  UPDATE tbs_trips SET decided_at=NULL,decided_by=NULL WHERE id=tid AND status='open';
 END IF;
 RETURN r;
END $$;
COMMIT;
