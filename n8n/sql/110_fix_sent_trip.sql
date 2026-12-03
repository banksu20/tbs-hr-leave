BEGIN;
ALTER TABLE tbs_trips ADD COLUMN IF NOT EXISTS reopened_at timestamptz;
ALTER TABLE tbs_trips ADD COLUMN IF NOT EXISTS reopen_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION tbs_trip_fix_block(t tbs_trips) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT CASE
  WHEN t.status NOT IN ('submitted','flagged') THEN 'Accounting has already handled this trip. Please tell them what is wrong.'
  WHEN t.reopen_count>=3 THEN 'This trip was already corrected 3 times. Please tell accounting what is wrong.'
  WHEN EXISTS(SELECT 1 FROM tbs_travel_forms f WHERE f.user_id=t.user_id AND f.month=date_trunc('month',t.trip_date)::date AND f.updated_at>t.submitted_at)
   OR EXISTS(SELECT 1 FROM tbs_sync_jobs q WHERE q.kind='email' AND q.user_id=t.user_id AND q.payload->>'form'=to_char(t.trip_date,'YYYY-MM') AND q.created_at>t.submitted_at)
   THEN 'Accounting has already prepared your form for this month. Please tell them what is wrong.' END;
$$;

DO $$
DECLARE d text; n text;
BEGIN
 d:=pg_get_functiondef('tbs_trip_json(tbs_trips,boolean)'::regprocedure);
 IF position('canFix' IN d)=0 THEN
  n:=replace(d,'''paidAt'',t.paid_at,','''paidAt'',t.paid_at,''reopened'',t.reopened_at IS NOT NULL,''canFix'',tbs_trip_fix_block(t) IS NULL,');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_json anchor not found'; END IF;
  EXECUTE n;
 END IF;
 d:=pg_get_functiondef('tbs_trip_notice(tbs_trips)'::regprocedure);
 IF position('tbs_trip_fix_block' IN d)=0 THEN
  n:=replace(d,'''ถ้าไม่ถูกต้อง แจ้งฝ่ายบัญชีก่อนจ่ายเงิน / If anything is wrong, tell accounting before it is paid.''',
   'CASE WHEN tbs_trip_fix_block(t) IS NULL THEN ''ถ้าไม่ถูกต้อง กดปุ่มด้านล่างเพื่อแก้ไขก่อนจ่ายเงิน / If anything is wrong, tap the button below to fix it before it is paid.'' ELSE ''ถ้าไม่ถูกต้อง แจ้งฝ่ายบัญชีก่อนจ่ายเงิน / If anything is wrong, tell accounting before it is paid.'' END');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_notice text anchor not found'; END IF;
  d:=n;
  n:=replace(d,'''layout'',''vertical'',''contents'',jsonb_build_array(jsonb_build_object(''type'',''button''','''layout'',''vertical'',''spacing'',''sm'',''contents'',jsonb_build_array(jsonb_build_object(''type'',''button''');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_notice footer anchor not found'; END IF;
  d:=n;
  n:=replace(d,'''uri'',''https://liff.line.me/2008617589-89gR1Y3Y/travel'')))))))))',
   '''uri'',''https://liff.line.me/2008617589-89gR1Y3Y/travel'')))||CASE WHEN tbs_trip_fix_block(t) IS NULL THEN jsonb_build_array(jsonb_build_object(''type'',''button'',''style'',''secondary'',''height'',''sm'',''action'',jsonb_build_object(''type'',''uri'',''label'',''มีข้อผิดพลาด / Something is wrong'',''uri'',''https://liff.line.me/2008617589-89gR1Y3Y/travel''||chr(63)||''fix=''||t.id))) ELSE ''[]''::jsonb END))))))');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_notice button anchor not found'; END IF;
  EXECUTE n;
 END IF;
 IF to_regprocedure('tbs_trip_flags_before_fix(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flags(tbs_trips) RENAME TO tbs_trip_flags_before_fix;
 END IF;
 IF to_regprocedure('tbs_trip_flag_text_before_fix(text)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flag_text(text) RENAME TO tbs_trip_flag_text_before_fix;
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_fix(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_fix;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_flags(t tbs_trips) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN t.reopened_at IS NOT NULL THEN ARRAY['corrected'] ELSE '{}'::text[] END||tbs_trip_flags_before_fix(t);
$$;
CREATE OR REPLACE FUNCTION tbs_trip_flag_text(f text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE f WHEN 'corrected' THEN 'แก้ไขหลังส่งแล้ว / Corrected after sending' ELSE tbs_trip_flag_text_before_fix(f) END;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text; t tbs_trips%ROWTYPE; why text; BEGIN
 IF operation<>'travel-reopen' THEN RETURN tbs_travel_employee_before_fix(operation,payload); END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
 END IF;
 IF NOT tbs_travel_eligible(uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Travel claims are not open for your account yet.'); END IF;
 SELECT * INTO t FROM tbs_trips WHERE id=NULLIF(payload->>'tripId','')::integer AND user_id=uid FOR UPDATE;
 IF t.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Trip not found.'); END IF;
 IF t.status='open' THEN RETURN tbs_travel_state(uid); END IF;
 why:=tbs_trip_fix_block(t);
 IF why IS NOT NULL THEN RETURN tbs_travel_state(uid)||jsonb_build_object('ok',false,'statusCode',409,'error',why); END IF;
 BEGIN
  UPDATE tbs_trips SET status='open',flags='{}',auto_closed=false,submitted_at=NULL,reopened_at=now(),reopen_count=reopen_count+1 WHERE id=t.id;
 EXCEPTION WHEN unique_violation THEN
  RETURN tbs_travel_state(uid)||jsonb_build_object('ok',false,'statusCode',409,'error','Finish your open trip first, then fix this one.');
 END;
 RETURN tbs_travel_state(uid);
END $$;
COMMIT;
