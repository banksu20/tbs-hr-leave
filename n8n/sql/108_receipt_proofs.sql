BEGIN;
CREATE TABLE IF NOT EXISTS tbs_trip_receipt_proofs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 receipt_id uuid NOT NULL REFERENCES tbs_trip_receipts(id) ON DELETE CASCADE,
 trip_id integer NOT NULL,
 mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','application/pdf')),
 content bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tbs_trip_receipt_proofs_receipt ON tbs_trip_receipt_proofs(receipt_id);
CREATE TABLE IF NOT EXISTS tbs_trip_receipt_proofs_removed (LIKE tbs_trip_receipt_proofs INCLUDING DEFAULTS);
ALTER TABLE tbs_trip_receipt_proofs_removed ADD COLUMN IF NOT EXISTS removed_at timestamptz NOT NULL DEFAULT now();
CREATE OR REPLACE FUNCTION tbs_keep_removed_proof() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO tbs_trip_receipt_proofs_removed SELECT * FROM jsonb_populate_record(NULL::tbs_trip_receipt_proofs_removed,to_jsonb(OLD)||jsonb_build_object('removed_at',now()));
 RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS tbs_keep_removed_proof ON tbs_trip_receipt_proofs;
CREATE TRIGGER tbs_keep_removed_proof BEFORE DELETE ON tbs_trip_receipt_proofs FOR EACH ROW EXECUTE FUNCTION tbs_keep_removed_proof();

ALTER TABLE tbs_trip_receipts ADD COLUMN IF NOT EXISTS confirmed_separate boolean NOT NULL DEFAULT false;
ALTER TABLE tbs_trip_receipts_removed ADD COLUMN IF NOT EXISTS confirmed_separate boolean NOT NULL DEFAULT false;

DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_proof(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_proof;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text:=tbs_resolve_employee(payload->>'accountId'); t tbs_trips%ROWTYPE; rc tbs_trip_receipts%ROWTYPE; pf tbs_trip_receipt_proofs%ROWTYPE; r jsonb; BEGIN
 IF operation='travel-receipt-image' THEN
  SELECT * INTO pf FROM tbs_trip_receipt_proofs WHERE id::text=payload->>'receiptId';
  IF pf.id IS NULL THEN RETURN tbs_travel_employee_before_proof(operation,payload); END IF;
  r:=tbs_travel_employee_before_proof(operation,payload||jsonb_build_object('receiptId',pf.receipt_id::text));
  IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
  RETURN jsonb_build_object('ok',true,'mime',pf.mime,'content',encode(pf.content,'base64'));
 END IF;
 IF operation='travel-receipt-proof-add' THEN
  IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
   RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
  END IF;
  SELECT * INTO t FROM tbs_trips WHERE id=NULLIF(payload->>'tripId','')::integer AND user_id=uid FOR UPDATE;
  IF t.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Trip not found.'); END IF;
  IF t.status<>'open' THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','This trip is already closed.')||tbs_travel_state(uid)-'ok'; END IF;
  SELECT * INTO rc FROM tbs_trip_receipts WHERE trip_id=t.id AND id::text=payload->>'receiptId';
  IF rc.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Receipt not found.'); END IF;
  IF COALESCE(payload->>'mime','') NOT IN ('image/jpeg','image/png','application/pdf') OR length(COALESCE(payload->>'content',''))<10 THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Add a photo of the payment.');
  END IF;
  IF (SELECT count(*) FROM tbs_trip_receipt_proofs WHERE receipt_id=rc.id)>=5 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','A receipt can have up to 5 proofs.'); END IF;
  INSERT INTO tbs_trip_receipt_proofs(receipt_id,trip_id,mime,content) VALUES(rc.id,t.id,payload->>'mime',decode(payload->>'content','base64'));
  RETURN tbs_travel_state(uid);
 END IF;
 r:=tbs_travel_employee_before_proof(operation,payload);
 IF operation='travel-receipt-add' AND COALESCE(payload->>'separate','')='true' AND COALESCE((r->>'ok')::boolean,false) THEN
  UPDATE tbs_trip_receipts SET confirmed_separate=true WHERE id=(SELECT x.id FROM tbs_trip_receipts x JOIN tbs_trips y ON y.id=x.trip_id
   WHERE y.user_id=uid AND x.trip_id=NULLIF(payload->>'tripId','')::integer ORDER BY x.created_at DESC,x.id DESC LIMIT 1);
  r:=tbs_travel_state(uid);
 END IF;
 RETURN r;
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_dashboard_auth_before_proof(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_dashboard_auth(jsonb) RENAME TO tbs_dashboard_auth_before_proof;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_dashboard_auth(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE pf tbs_trip_receipt_proofs%ROWTYPE; r jsonb; BEGIN
 IF payload->>'operation'<>'travel-receipt' THEN RETURN tbs_dashboard_auth_before_proof(payload); END IF;
 SELECT * INTO pf FROM tbs_trip_receipt_proofs WHERE id::text=payload#>>'{body,receiptId}';
 IF pf.id IS NULL THEN RETURN tbs_dashboard_auth_before_proof(payload); END IF;
 r:=tbs_dashboard_auth_before_proof(jsonb_set(payload,'{body,receiptId}',to_jsonb(pf.receipt_id::text)));
 IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
 RETURN jsonb_build_object('ok',true,'mime',pf.mime,'content',encode(pf.content,'base64'));
END $$;

DO $$
DECLARE d text; n text;
 proofs text:='''proofs'',(SELECT COALESCE(jsonb_agg(jsonb_build_object(''id'',p.id,''mime'',p.mime,''createdAt'',p.created_at) ORDER BY p.created_at),''[]''::jsonb) FROM tbs_trip_receipt_proofs p WHERE p.receipt_id=';
BEGIN
 d:=pg_get_functiondef('tbs_trip_json(tbs_trips,boolean)'::regprocedure);
 IF position('tbs_trip_receipt_proofs' IN d)=0 THEN
  n:=replace(d,'''readDate'',r.read_date,','''readDate'',r.read_date,''separate'',r.confirmed_separate,'||proofs||'r.id),');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_json anchor not found'; END IF;
  EXECUTE n;
 END IF;
 d:=pg_get_functiondef('tbs_travel_form_evidence(text,date)'::regprocedure);
 IF position('tbs_trip_receipt_proofs' IN d)=0 THEN
  n:=replace(d,'''originalReceivedAt'',original_received_at)','''originalReceivedAt'',original_received_at,''separate'',confirmed_separate,'||proofs||'z.id))');
  IF n=d THEN RAISE EXCEPTION 'tbs_travel_form_evidence anchor not found'; END IF;
  EXECUTE n;
 END IF;
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_trip_flags_before_double(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flags(tbs_trips) RENAME TO tbs_trip_flags_before_double;
 END IF;
 IF to_regprocedure('tbs_trip_flag_text_before_double(text)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flag_text(text) RENAME TO tbs_trip_flag_text_before_double;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_trip_flags(t tbs_trips) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT tbs_trip_flags_before_double(t)||CASE WHEN EXISTS(SELECT 1 FROM tbs_trip_receipts a JOIN tbs_trip_receipts b ON b.trip_id=a.trip_id AND b.kind=a.kind AND b.amount=a.amount
   AND (b.created_at,b.id::text)>(a.created_at,a.id::text) AND NOT b.confirmed_separate WHERE a.trip_id=t.id) THEN ARRAY['receipt_double'] ELSE '{}'::text[] END;
$$;
CREATE OR REPLACE FUNCTION tbs_trip_flag_text(f text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE f WHEN 'receipt_double' THEN 'อาจเบิกซ้ำ / Possible double receipt' ELSE tbs_trip_flag_text_before_double(f) END;
$$;
COMMIT;
