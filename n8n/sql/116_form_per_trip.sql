BEGIN;
CREATE TABLE IF NOT EXISTS tbs_travel_trip_forms(
 trip_id integer PRIMARY KEY REFERENCES tbs_trips(id) ON DELETE CASCADE,
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND length(data::text)<=40000),
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);

DO $$
DECLARE d text; n text;
BEGIN
 d:=pg_get_functiondef('tbs_travel_form_default(text,date)'::regprocedure);
 IF position('quotation_no' IN d)=0 THEN
  n:=replace(d,'string_agg(s.client_name,'', '' ORDER BY s.seq)','string_agg(s.client_name||COALESCE('' (''||s.quotation_no||'')'',''''),'', '' ORDER BY s.seq)');
  IF n=d THEN RAISE EXCEPTION 'tbs_travel_form_default client anchor not found'; END IF;
  EXECUTE n;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_trip_form_target(trip integer) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT 'trip:'||trip;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_trip_form_last_email(trip integer) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('at',a.created_at,'by',COALESCE(d.username,''))
 FROM tbs_dashboard_account_audit a LEFT JOIN tbs_dashboard_accounts d ON d.id=a.actor_id
 WHERE a.action='travel-form-email' AND a.target=tbs_travel_trip_form_target(trip) ORDER BY a.created_at DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_trip_form_data(t tbs_trips) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE e tbs_employees%ROWTYPE; m date:=date_trunc('month',t.trip_date)::date; r jsonb; BEGIN
 SELECT * INTO e FROM tbs_employees WHERE user_id=t.user_id;
 PERFORM set_config('tbs.form_trip',t.id::text,true);
 r:=jsonb_build_object('ok',true,'tripId',t.id,'month',to_char(m,'YYYY-MM'),'date',t.trip_date,'userId',t.user_id,
  'code',CASE WHEN e.employment_type='intern' THEN 'INT-'||lpad(COALESCE(e.intern_number,0)::text,3,'0') ELSE 'TBS-'||lpad(COALESCE(e.tbs_id,0)::text,3,'0') END,
  'saved',(SELECT jsonb_build_object('updatedAt',f.updated_at,'updatedBy',f.updated_by) FROM tbs_travel_trip_forms f WHERE f.trip_id=t.id),
  'form',COALESCE((SELECT f.data FROM tbs_travel_trip_forms f WHERE f.trip_id=t.id),tbs_travel_form_default(t.user_id,m)),
  'evidence',tbs_travel_form_evidence(t.user_id,m),
  'routes',tbs_travel_form_routes(t.user_id,m),
  'payeeMissing',NOT EXISTS(SELECT 1 FROM tbs_travel_payee WHERE user_id=t.user_id),
  'mailTo',(SELECT tbs_mask_email(accounting_email) FROM tbs_travel_settings WHERE singleton),
  'lastEmail',tbs_travel_trip_form_last_email(t.id));
 PERFORM set_config('tbs.form_trip','',true);
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_trip_form_admin(op text,b jsonb,actor tbs_dashboard_accounts) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE t tbs_trips%ROWTYPE; d jsonb; f jsonb; pdf text:=COALESCE(b->>'pdf',''); mail text; e tbs_employees%ROWTYPE;
 who text; code text; total numeric; receipts integer; label text; clients text; body text; BEGIN
 IF actor.role NOT IN ('admin','ceo','hr','accounting') THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted'); END IF;
 SELECT * INTO t FROM tbs_trips WHERE id=CASE WHEN COALESCE(b->>'tripId','')~'^[1-9][0-9]{0,8}$' THEN (b->>'tripId')::integer END;
 IF t.id IS NULL OR t.status IN ('open','cancelled') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Trip not found.'); END IF;
 SELECT * INTO e FROM tbs_employees WHERE user_id=t.user_id;
 IF op='travel-trip-form-save' THEN
  IF jsonb_typeof(b->'data')<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the details and try again.'); END IF;
  d:=tbs_travel_form_clean(b->'data');
  INSERT INTO tbs_travel_trip_forms(trip_id,data,updated_by) VALUES(t.id,d,actor.username)
   ON CONFLICT(trip_id) DO UPDATE SET data=EXCLUDED.data,updated_at=now(),updated_by=EXCLUDED.updated_by;
  IF (d->>'idNo')~'^[0-9]{13}$' AND (d->>'account')~'^[0-9]{10,15}$' AND length(btrim(d->>'nameTh'))>=2 AND length(btrim(d->>'nameEn'))>=2 AND length(btrim(d->>'position'))>=2 AND length(btrim(d->>'bank'))>=2 THEN
   PERFORM tbs_travel_payee_save(t.user_id,d,actor.username);
  END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'travel-form-save',tbs_travel_trip_form_target(t.id));
 ELSIF op='travel-trip-form-reset' THEN
  DELETE FROM tbs_travel_trip_forms WHERE trip_id=t.id;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'travel-form-reset',tbs_travel_trip_form_target(t.id));
 ELSIF op='travel-trip-form-email' THEN
  SELECT accounting_email INTO mail FROM tbs_travel_settings WHERE singleton;
  IF mail IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Add the accounting email in Travel settings first.'); END IF;
  IF length(pdf) NOT BETWEEN 200 AND 6000000 OR left(pdf,7)<>'JVBERi0' OR pdf!~'^[A-Za-z0-9+/]+={0,2}$' THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','The PDF could not be read. Try again.');
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('tbs_travel_form_email:'||t.user_id));
  IF EXISTS(SELECT 1 FROM tbs_sync_jobs WHERE kind='email' AND user_id=t.user_id AND payload->>'trip'=t.id::text AND created_at>now()-interval '1 minute') THEN
   RETURN jsonb_build_object('ok',false,'statusCode',429,'error','This form was just sent. Wait a minute before sending it again.');
  END IF;
  f:=tbs_travel_trip_form_data(t)->'form';
  who:=COALESCE(NULLIF(btrim(f->>'nameTh'),''),btrim(concat_ws(' ',e.first_name,e.last_name)));
  code:=CASE WHEN e.employment_type='intern' THEN 'INT-'||lpad(COALESCE(e.intern_number,0)::text,3,'0') ELSE 'TBS-'||lpad(COALESCE(e.tbs_id,0)::text,3,'0') END;
  SELECT COALESCE(sum(CASE WHEN COALESCE(x->>'amount','')~'^-?[0-9]+(\.[0-9]+)?$' THEN (x->>'amount')::numeric END),0) INTO total FROM jsonb_array_elements(COALESCE(f->'rows','[]'::jsonb)) x;
  SELECT count(*) INTO receipts FROM tbs_trip_receipts WHERE trip_id=t.id;
  SELECT left(COALESCE(string_agg(client_name,', ' ORDER BY seq),'-'),120) INTO clients FROM tbs_trip_stops WHERE trip_id=t.id;
  label:=to_char(t.trip_date,'DD/MM/YYYY')||' · '||clients;
  body:=tbs_mail_text('ใบขอเบิกค่าใช้จ่าย · Reimbursement form',13,'#06c755',true)
   ||tbs_mail_text(tbs_html(who),20,'#111111',true,6)
   ||tbs_mail_text(tbs_html(code||' · '||COALESCE(NULLIF(e.department,''),'—')||' · '||label),14,'#6b7280',false,2)
   ||tbs_mail_box(tbs_mail_text('รวมทั้งสิ้น · Total',13,'#6b7280')||tbs_mail_text('฿'||to_char(total,'FM999,999,990.00'),26,'#111111',true,2)
    ||tbs_mail_text(receipts||' ใบเสร็จ · receipt'||CASE WHEN receipts=1 THEN '' ELSE 's' END,13,'#6b7280',false,4),'#f3f4f6',16)
   ||tbs_mail_text('ไฟล์ PDF แนบมาด้วย: หน้าแรกคือใบขอเบิก ตามด้วยหลักฐานการจ่ายเงิน พิมพ์ ลงชื่อ แล้วเก็บเข้าแฟ้ม',14,'#111111',false,16)
   ||tbs_mail_text('The PDF is attached: page 1 is the form, then the payment evidence. Print it, sign it and file it.',14,'#374151',false,6);
  INSERT INTO tbs_sync_jobs(kind,user_id,payload) VALUES('email',t.user_id,jsonb_build_object(
   'to',mail,'trip',t.id::text,
   'subject','ใบขอเบิกค่าใช้จ่าย / Reimbursement form: '||who||' · '||label,
   'html',tbs_mail_bubble(body,'',tbs_html('Sent from TBS HR by '||actor.username||'.'),'Reimbursement form for '||who||' · '||label),
   'attachment',jsonb_build_object('name','Reimbursement '||code||' '||to_char(t.trip_date,'YYYY-MM-DD')||' '||t.id||'.pdf','mime','application/pdf','data',pdf)));
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'travel-form-email',tbs_travel_trip_form_target(t.id));
  RETURN jsonb_build_object('ok',true,'sentTo',tbs_mask_email(mail),'lastEmail',tbs_travel_trip_form_last_email(t.id));
 END IF;
 RETURN tbs_travel_trip_form_data(t);
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_dashboard_auth_before_trip_form(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_dashboard_auth(jsonb) RENAME TO tbs_dashboard_auth_before_trip_form;
 END IF;
 IF to_regprocedure('tbs_trip_fix_block_before_trip_form(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_fix_block(tbs_trips) RENAME TO tbs_trip_fix_block_before_trip_form;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_fix_block(t tbs_trips) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE(tbs_trip_fix_block_before_trip_form(t),CASE
  WHEN t.status IN ('submitted','flagged') AND (EXISTS(SELECT 1 FROM tbs_travel_trip_forms f WHERE f.trip_id=t.id AND f.updated_at>t.submitted_at)
   OR EXISTS(SELECT 1 FROM tbs_sync_jobs q WHERE q.kind='email' AND q.user_id=t.user_id AND q.payload->>'trip'=t.id::text AND q.created_at>t.submitted_at))
  THEN 'Accounting has already prepared the form for this trip. Please tell them what is wrong.' END);
$$;

CREATE OR REPLACE FUNCTION tbs_dashboard_auth(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE actor tbs_dashboard_accounts%ROWTYPE; op text:=payload->>'operation'; r jsonb; BEGIN
 IF op IN ('travel-trip-form','travel-trip-form-save','travel-trip-form-reset','travel-trip-form-email') THEN
  SELECT * INTO actor FROM tbs_dashboard_actor(payload->>'sessionHash');
  IF actor.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',401,'error','Sign in required'); END IF;
  RETURN tbs_travel_trip_form_admin(op,COALESCE(payload->'body','{}'::jsonb),actor);
 END IF;
 r:=tbs_dashboard_auth_before_trip_form(payload);
 IF op IN ('travel-payout','travel-payout-paid') AND COALESCE((r->>'ok')::boolean,false) AND jsonb_typeof(r->'people')='array' THEN
  r:=jsonb_set(r,'{people}',(SELECT COALESCE(jsonb_agg(jsonb_set(x,'{lines}',(SELECT COALESCE(jsonb_agg(l||jsonb_build_object('formEmailedAt',tbs_travel_trip_form_last_email((l->>'id')::integer)->'at') ORDER BY lo),'[]'::jsonb)
    FROM jsonb_array_elements(COALESCE(x->'lines','[]'::jsonb)) WITH ORDINALITY q(l,lo))) ORDER BY o),'[]'::jsonb)
   FROM jsonb_array_elements(r->'people') WITH ORDINALITY e(x,o)));
 END IF;
 RETURN r;
END $$;
COMMIT;
