BEGIN;
INSERT INTO tbs_dashboard_accounts(username,password_hash,role,active) VALUES('crm','crm-link-no-login','accounting',false) ON CONFLICT(username) DO NOTHING;
CREATE OR REPLACE FUNCTION tbs_crm_accounting(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; h text; r jsonb; BEGIN
 IF op IS NULL OR op NOT IN ('travel-trips','travel-trip','travel-receipt','travel-decide','travel-mark','travel-payout','travel-payout-paid') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted');
 END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm' AND role='accounting' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','Travel claims are not open in the CRM yet.'); END IF;
 h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
 INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
 r:=tbs_dashboard_auth(jsonb_build_object('operation',op,'sessionHash',h,'body',b));
 DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 IF COALESCE((r->>'ok')::boolean,false) AND op IN ('travel-decide','travel-mark','travel-payout-paid') THEN
  IF op='travel-decide' THEN UPDATE tbs_trips SET decided_by=left('CRM · '||who,120) WHERE id=NULLIF(b->>'id','')::integer; END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
   left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'month',''),NULLIF(b->>'userId',''),who),300));
 END IF;
 RETURN r;
END $$;
COMMIT;
