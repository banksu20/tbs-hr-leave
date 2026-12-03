BEGIN;
CREATE OR REPLACE FUNCTION tbs_trip_on_form(t tbs_trips) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN COALESCE(current_setting('tbs.form_trip',true),'')<>'' THEN t.id::text=current_setting('tbs.form_trip',true) ELSE t.status IN ('submitted','approved','paid') END;
$$;

DO $$
DECLARE f text; d text; n text;
BEGIN
 FOREACH f IN ARRAY ARRAY['tbs_travel_form_default(text,date)','tbs_travel_form_evidence(text,date)','tbs_travel_form_routes(text,date)'] LOOP
  d:=pg_get_functiondef(f::regprocedure);
  IF position('tbs_trip_on_form' IN d)=0 THEN
   n:=replace(d,'x.status IN (''submitted'',''approved'',''paid'')','tbs_trip_on_form(x)');
   IF n=d THEN RAISE EXCEPTION '% filter not found',f; END IF;
   EXECUTE n;
  END IF;
 END LOOP;
 d:=pg_get_functiondef('tbs_trip_notice(tbs_trips)'::regprocedure);
 IF position('See the form' IN d)=0 THEN
  n:=replace(d,'''label'',''ดูทริปของฉัน / My trips'',''uri'',''https://liff.line.me/2008617589-89gR1Y3Y/travel''',
   '''label'',''ดูใบขอเบิก / See the form'',''uri'',''https://liff.line.me/2008617589-89gR1Y3Y/travel''||chr(63)||''form=''||t.id');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_notice button not found'; END IF;
  EXECUTE n;
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_form(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_form;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text; t tbs_trips%ROWTYPE; m date; r jsonb; BEGIN
 IF operation<>'travel-form-own' THEN RETURN tbs_travel_employee_before_form(operation,payload); END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
 END IF;
 SELECT * INTO t FROM tbs_trips WHERE id=NULLIF(payload->>'tripId','')::integer AND user_id=uid AND status<>'cancelled';
 IF t.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Trip not found.'); END IF;
 m:=date_trunc('month',t.trip_date)::date;
 PERFORM set_config('tbs.form_trip',t.id::text,true);
 r:=jsonb_build_object('ok',true,'month',to_char(m,'YYYY-MM'),'userId','','code','','saved',NULL,
  'form',tbs_travel_form_default(uid,m),'evidence',tbs_travel_form_evidence(uid,m),'routes',tbs_travel_form_routes(uid,m),
  'payeeMissing',NOT EXISTS(SELECT 1 FROM tbs_travel_payee WHERE user_id=uid));
 PERFORM set_config('tbs.form_trip','',true);
 RETURN r;
END $$;
COMMIT;
