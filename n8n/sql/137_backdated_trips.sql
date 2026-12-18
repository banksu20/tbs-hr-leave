BEGIN;
ALTER TABLE tbs_trips ADD COLUMN IF NOT EXISTS backdated boolean NOT NULL DEFAULT false;
ALTER TABLE tbs_trips ADD COLUMN IF NOT EXISTS late_note text CHECK(late_note IS NULL OR length(late_note) BETWEEN 5 AND 1000);
ALTER TABLE tbs_travel_settings ADD COLUMN IF NOT EXISTS backdate_open boolean NOT NULL DEFAULT false;
ALTER TABLE tbs_travel_settings ADD COLUMN IF NOT EXISTS backdate_days integer NOT NULL DEFAULT 30 CHECK(backdate_days BETWEEN 1 AND 90);

CREATE TABLE IF NOT EXISTS tbs_travel_backdate_testers(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 added_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO tbs_travel_backdate_testers(user_id) SELECT user_id FROM tbs_employees WHERE user_id='U102590590d02874df5cac949938eb141' ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_trip_evidence(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trip_id integer NOT NULL REFERENCES tbs_trips(id) ON DELETE CASCADE,
 mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','application/pdf')),
 content bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tbs_trip_evidence_trip ON tbs_trip_evidence(trip_id);
CREATE TABLE IF NOT EXISTS tbs_trip_evidence_removed (LIKE tbs_trip_evidence INCLUDING DEFAULTS);
ALTER TABLE tbs_trip_evidence_removed ADD COLUMN IF NOT EXISTS removed_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION tbs_keep_removed_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO tbs_trip_evidence_removed SELECT * FROM jsonb_populate_record(NULL::tbs_trip_evidence_removed,to_jsonb(OLD)||jsonb_build_object('removed_at',now()));
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS tbs_keep_removed_evidence ON tbs_trip_evidence;
CREATE TRIGGER tbs_keep_removed_evidence BEFORE DELETE ON tbs_trip_evidence FOR EACH ROW EXECUTE FUNCTION tbs_keep_removed_evidence();

CREATE OR REPLACE FUNCTION tbs_travel_backdate_ok(uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT tbs_travel_eligible(uid) AND (COALESCE((SELECT backdate_open FROM tbs_travel_settings WHERE singleton),false)
  OR EXISTS(SELECT 1 FROM tbs_travel_backdate_testers WHERE user_id=uid));
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_travel_state_before_backdate(text)') IS NULL THEN
  ALTER FUNCTION tbs_travel_state(text) RENAME TO tbs_travel_state_before_backdate;
 END IF;
 IF to_regprocedure('tbs_trip_json_before_backdate(tbs_trips,boolean)') IS NULL THEN
  ALTER FUNCTION tbs_trip_json(tbs_trips,boolean) RENAME TO tbs_trip_json_before_backdate;
 END IF;
 IF to_regprocedure('tbs_trip_flags_before_backdate(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flags(tbs_trips) RENAME TO tbs_trip_flags_before_backdate;
 END IF;
 IF to_regprocedure('tbs_trip_flag_text_before_backdate(text)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flag_text(text) RENAME TO tbs_trip_flag_text_before_backdate;
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_backdate(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_backdate;
 END IF;
 IF to_regprocedure('tbs_crm_accounting_before_backdate(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_accounting(jsonb) RENAME TO tbs_crm_accounting_before_backdate;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_state(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT tbs_travel_state_before_backdate(uid)||jsonb_build_object('backdate',jsonb_build_object('allowed',tbs_travel_backdate_ok(uid),
  'from',(now() AT TIME ZONE 'Asia/Bangkok')::date-s.backdate_days,'to',(now() AT TIME ZONE 'Asia/Bangkok')::date-1))
 FROM tbs_travel_settings s WHERE s.singleton;
$$;

CREATE OR REPLACE FUNCTION tbs_trip_json(t tbs_trips,with_detail boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT tbs_trip_json_before_backdate(t,with_detail)||jsonb_build_object('backdated',t.backdated,'lateNote',t.late_note)
  ||CASE WHEN with_detail THEN jsonb_build_object('evidence',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',v.id,'mime',v.mime,'createdAt',v.created_at) ORDER BY v.created_at,v.id),'[]'::jsonb)
   FROM tbs_trip_evidence v WHERE v.trip_id=t.id)) ELSE '{}'::jsonb END;
$$;

CREATE OR REPLACE FUNCTION tbs_trip_flags(t tbs_trips) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN t.backdated THEN ARRAY['backdated']||ARRAY(SELECT f FROM unnest(tbs_trip_flags_before_backdate(t)) f
   WHERE f IN ('corrected','over_cap','fare_high','receipt_not_receipt','receipt_date','receipt_duplicate','receipt_kind','receipt_double'))
  ELSE tbs_trip_flags_before_backdate(t) END;
$$;

CREATE OR REPLACE FUNCTION tbs_trip_flag_text(f text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE f WHEN 'backdated' THEN 'เบิกย้อนหลัง / Backdated' ELSE tbs_trip_flag_text_before_backdate(f) END;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text; s tbs_travel_settings%ROWTYPE; t tbs_trips%ROWTYPE; ev tbs_trip_evidence%ROWTYPE; d date; today date:=(now() AT TIME ZONE 'Asia/Bangkok')::date;
 stops jsonb:=payload->'stops'; legs jsonb:=payload->'legs'; x jsonb; i integer; n integer; prev integer; p_id integer; st_id integer; note text; BEGIN
 IF operation NOT IN ('travel-backdate','travel-evidence-add','travel-evidence-remove','travel-receipt-image','travel-add-stop','travel-arrive','travel-return') THEN
  RETURN tbs_travel_employee_before_backdate(operation,payload);
 END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 IF operation='travel-receipt-image' THEN
  SELECT v.* INTO ev FROM tbs_trip_evidence v JOIN tbs_trips y ON y.id=v.trip_id WHERE y.user_id=uid AND v.id::text=payload->>'receiptId';
  IF ev.id IS NULL THEN RETURN tbs_travel_employee_before_backdate(operation,payload); END IF;
  RETURN jsonb_build_object('ok',true,'mime',ev.mime,'content',encode(ev.content,'base64'));
 END IF;
 IF operation IN ('travel-add-stop','travel-arrive','travel-return') THEN
  IF EXISTS(SELECT 1 FROM tbs_trips WHERE id=NULLIF(payload->>'tripId','')::integer AND user_id=uid AND backdated) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',409,'error','This is a past trip. Add receipts and send it.');
  END IF;
  RETURN tbs_travel_employee_before_backdate(operation,payload);
 END IF;
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
 END IF;
 IF NOT tbs_travel_backdate_ok(uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Past trips are not open for your account yet.'); END IF;
 SELECT * INTO s FROM tbs_travel_settings WHERE singleton;
 IF operation='travel-backdate' THEN
  IF s.office_lat IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','HR has not set the office location yet.'); END IF;
  IF COALESCE(payload->>'date','')!~'^\d{4}-\d{2}-\d{2}$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose the trip date.'); END IF;
  BEGIN d:=(payload->>'date')::date; EXCEPTION WHEN others THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose the trip date.'); END;
  IF d>=today OR d<today-s.backdate_days THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a day in the last '||s.backdate_days||' days, not today.');
  END IF;
  IF COALESCE(payload->>'purpose','') NOT IN ('deal','care') OR COALESCE(payload->>'mode','') NOT IN ('car','motorcycle','grab','taxi') OR (payload->>'mode'='motorcycle' AND s.motorcycle_rate IS NULL) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose why you went and how you travelled.');
  END IF;
  note:=btrim(COALESCE(payload->>'note',''));
  IF length(note) NOT BETWEEN 5 AND 1000 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Say why you are claiming late.'); END IF;
  IF jsonb_typeof(stops) IS DISTINCT FROM 'array' OR jsonb_array_length(stops) NOT BETWEEN 1 AND 10 THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Add 1 to 10 clients.');
  END IF;
  n:=jsonb_array_length(stops);
  FOR x IN SELECT value FROM jsonb_array_elements(stops) LOOP
   IF jsonb_typeof(x)<>'object' OR length(btrim(COALESCE(x->>'clientName',''))) NOT BETWEEN 1 AND 160 OR NOT tbs_travel_coord(x,'destLat','destLng') THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose each client and where you went.');
   END IF;
  END LOOP;
  IF jsonb_typeof(legs) IS DISTINCT FROM 'array' OR jsonb_array_length(legs)<>n+1
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(legs) k WHERE jsonb_typeof(k)<>'number' OR k::text::numeric NOT BETWEEN 0 AND 2000) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Distance is missing.');
  END IF;
  IF EXISTS(SELECT 1 FROM tbs_trips WHERE user_id=uid AND status='open') THEN
   RETURN tbs_travel_state(uid)||jsonb_build_object('ok',false,'statusCode',409,'error','Finish your open trip first.');
  END IF;
  INSERT INTO tbs_trips(user_id,trip_date,purpose,mode,start_from,rate,backdated,late_note)
   VALUES(uid,d,payload->>'purpose',payload->>'mode','office',CASE WHEN payload->>'mode'='motorcycle' THEN s.motorcycle_rate ELSE s.car_rate END,true,note) RETURNING * INTO t;
  INSERT INTO tbs_trip_points(trip_id,kind,lat,lng) VALUES(t.id,'start_office',s.office_lat,s.office_lng) RETURNING id INTO prev;
  FOR i IN 0..n-1 LOOP
   x:=stops->i;
   INSERT INTO tbs_trip_stops(trip_id,seq,client_name,label,lat,lng,quotation_no)
    VALUES(t.id,i+1,btrim(x->>'clientName'),left(COALESCE(x->>'destLabel',''),300),(x->>'destLat')::numeric,(x->>'destLng')::numeric,
     CASE WHEN t.purpose='deal' THEN NULLIF(left(btrim(COALESCE(x->>'dealRef','')),120),'') END) RETURNING id INTO st_id;
   INSERT INTO tbs_trip_points(trip_id,kind,stop_id,lat,lng) VALUES(t.id,'arrive',st_id,(x->>'destLat')::numeric,(x->>'destLng')::numeric) RETURNING id INTO p_id;
   INSERT INTO tbs_trip_legs(trip_id,from_point,to_point,route_km,km,amount) VALUES(t.id,prev,p_id,round((legs->>i)::numeric,2),round((legs->>i)::numeric,2),0);
   prev:=p_id;
  END LOOP;
  INSERT INTO tbs_trip_points(trip_id,kind,lat,lng) VALUES(t.id,'return_office',s.office_lat,s.office_lng) RETURNING id INTO p_id;
  INSERT INTO tbs_trip_legs(trip_id,from_point,to_point,route_km,km,amount) VALUES(t.id,prev,p_id,round((legs->>n)::numeric,2),round((legs->>n)::numeric,2),0);
  RETURN tbs_travel_state(uid);
 END IF;
 SELECT * INTO t FROM tbs_trips WHERE id=NULLIF(payload->>'tripId','')::integer AND user_id=uid FOR UPDATE;
 IF t.id IS NULL OR NOT t.backdated THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Trip not found.'); END IF;
 IF t.status<>'open' THEN RETURN tbs_travel_state(uid)||jsonb_build_object('ok',false,'statusCode',409,'error','This trip is already closed.'); END IF;
 IF operation='travel-evidence-add' THEN
  IF COALESCE(payload->>'mime','') NOT IN ('image/jpeg','image/png','application/pdf') OR length(COALESCE(payload->>'content',''))<10 THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Add a photo or PDF.');
  END IF;
  IF (SELECT count(*) FROM tbs_trip_evidence WHERE trip_id=t.id)>=5 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Up to 5 files.'); END IF;
  INSERT INTO tbs_trip_evidence(trip_id,mime,content) VALUES(t.id,payload->>'mime',decode(payload->>'content','base64'));
 ELSE
  DELETE FROM tbs_trip_evidence WHERE trip_id=t.id AND id::text=payload->>'evidenceId';
 END IF;
 RETURN tbs_travel_state(uid);
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_accounting(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE ev tbs_trip_evidence%ROWTYPE; r jsonb; BEGIN
 IF payload->>'operation' IS DISTINCT FROM 'travel-receipt' THEN RETURN tbs_crm_accounting_before_backdate(payload); END IF;
 SELECT * INTO ev FROM tbs_trip_evidence WHERE id::text=payload#>>'{body,receiptId}';
 IF ev.id IS NULL THEN RETURN tbs_crm_accounting_before_backdate(payload); END IF;
 r:=tbs_crm_accounting_before_backdate(jsonb_build_object('operation','travel-trip','body',jsonb_build_object('id',ev.trip_id),'crmUser',payload->>'crmUser'));
 IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
 RETURN jsonb_build_object('ok',true,'mime',ev.mime,'content',encode(ev.content,'base64'));
END $$;
COMMIT;
