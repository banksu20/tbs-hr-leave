BEGIN;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 aid uuid; r jsonb; BEGIN
 IF op='voice-alert-save' THEN
  IF jsonb_typeof(b)<>'object' OR jsonb_typeof(b->'on')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
  SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
  IF aid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
  UPDATE tbs_voice_settings SET hr_alert=(b->>'on')::boolean WHERE singleton;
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
