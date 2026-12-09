BEGIN;
INSERT INTO tbs_dashboard_accounts(username,password_hash,role,active) VALUES('crm-hr','crm-link-no-login','admin',false) ON CONFLICT(username) DO NOTHING;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; h text; r jsonb; tag text; BEGIN
 IF op IS NULL OR op NOT IN ('data','history','leave-update','cancel-list','cancel-approve','cancel-reject') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted');
 END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
 INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
 r:=tbs_dashboard_auth((payload-'crmUser'-'sessionHash')||jsonb_build_object('sessionHash',h,'body',b));
 DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 IF op IN ('leave-update','cancel-approve','cancel-reject') THEN
  UPDATE tbs_change_history SET actor=tag WHERE actor=a.username OR actor LIKE a.username||' · %';
  IF COALESCE((r->>'ok')::boolean,false) THEN
   INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
    left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'requestId',''),who),300));
  END IF;
 END IF;
 RETURN r;
END $$;
COMMIT;
