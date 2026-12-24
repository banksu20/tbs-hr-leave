BEGIN;
ALTER TABLE tbs_voice_settings ADD COLUMN IF NOT EXISTS hr_alert boolean NOT NULL DEFAULT false;

DO $$ BEGIN
 IF to_regprocedure('tbs_voice_employee_before_alert(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_voice_employee(text,jsonb) RENAME TO tbs_voice_employee_before_alert;
 END IF;
 IF to_regprocedure('tbs_crm_hr_before_voice_alert(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_voice_alert;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_voice_hr_alert(item_id integer) RETURNS void LANGUAGE plpgsql AS $$
DECLARE i tbs_voice_items%ROWTYPE; hr text; who text; dept text; BEGIN
 IF NOT COALESCE((SELECT hr_alert FROM tbs_voice_settings WHERE singleton),false) THEN RETURN; END IF;
 SELECT hr_line_id INTO hr FROM tbs_policy_routing WHERE singleton;
 IF hr IS NULL OR hr !~ '^U[0-9a-f]{32}$' THEN RETURN; END IF;
 SELECT * INTO i FROM tbs_voice_items WHERE id=item_id;
 IF NOT FOUND THEN RETURN; END IF;
 who:=COALESCE(NULLIF(tbs_attendance_name(i.user_id),''),'Staff');
 SELECT department INTO dept FROM tbs_employees WHERE user_id=i.user_id;
 INSERT INTO tbs_sync_jobs(kind,user_id,payload) VALUES('line',hr,jsonb_build_object('to',hr,'messages',jsonb_build_array(jsonb_build_object('type','flex',
  'altText',left('ความคิดเห็นใหม่ / New feedback · '||who,300),
  'contents',jsonb_build_object('type','bubble',
   'body',jsonb_build_object('type','box','layout','vertical','spacing','sm','contents',jsonb_build_array(
    jsonb_build_object('type','text','text','ความคิดเห็นใหม่ / New feedback','weight','bold','color','#4F46E5','size','sm'),
    jsonb_build_object('type','text','text',left(who,80),'weight','bold','size','lg','color','#0F172A','wrap',true),
    jsonb_build_object('type','text','text',COALESCE(NULLIF(dept,''),'-'),'size','xs','color','#64748B'))),
   'footer',jsonb_build_object('type','box','layout','vertical','contents',jsonb_build_array(jsonb_build_object('type','button','style','primary','color','#4F46E5',
    'action',jsonb_build_object('type','uri','label','เปิดใน CRM / Open in CRM','uri','https://crm.womenrefugeeroute.org/hr/feedback?tab=feedback')))))))));
END $$;

CREATE OR REPLACE FUNCTION tbs_voice_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; uid text; last_id integer; new_id integer; BEGIN
 IF operation<>'voice-send' THEN RETURN tbs_voice_employee_before_alert(operation,payload); END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 SELECT max(id) INTO last_id FROM tbs_voice_items WHERE user_id=uid;
 r:=tbs_voice_employee_before_alert(operation,payload);
 IF COALESCE((r->>'ok')::boolean,false) AND uid IS NOT NULL THEN
  SELECT max(id) INTO new_id FROM tbs_voice_items WHERE user_id=uid;
  IF new_id IS NOT NULL AND new_id IS DISTINCT FROM last_id THEN PERFORM tbs_voice_hr_alert(new_id); END IF;
 END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 aid uuid; r jsonb; BEGIN
 IF op='voice-alert-save' THEN
  IF jsonb_typeof(b)<>'object' OR jsonb_typeof(b->'on')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
  SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
  IF aid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
  UPDATE tbs_voice_settings SET hr_alert=(b->>'on')::boolean,updated_at=now(),updated_by=left('CRM · '||who,120) WHERE singleton;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(aid,'crm-voice-alert-'||CASE WHEN (b->>'on')::boolean THEN 'on' ELSE 'off' END,who);
  RETURN jsonb_build_object('ok',true,'hrAlert',(b->>'on')::boolean);
 END IF;
 r:=tbs_crm_hr_before_voice_alert(payload);
 IF op='voice-overview' AND COALESCE((r->>'ok')::boolean,false) AND jsonb_typeof(r->'settings')='object' THEN
  r:=jsonb_set(r,'{settings,hrAlert}',to_jsonb(COALESCE((SELECT hr_alert FROM tbs_voice_settings WHERE singleton),false)));
 END IF;
 RETURN r;
END $$;
COMMIT;
