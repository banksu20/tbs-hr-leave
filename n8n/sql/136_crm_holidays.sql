BEGIN;
DO $$ BEGIN
 IF to_regprocedure('tbs_crm_hr_before_holidays(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_holidays;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; h text; r jsonb; BEGIN
 IF op IS DISTINCT FROM 'holidays' AND op IS DISTINCT FROM 'holidays-save' THEN RETURN tbs_crm_hr_before_holidays(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 IF op='holidays' THEN RETURN tbs_company_calendar(jsonb_build_object('action','read','year',b->'year')); END IF;
 PERFORM set_config('app.tbs_actor_label',left('CRM · '||who,120),true);
 h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
 INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
 r:=tbs_company_calendar(jsonb_build_object('action','save','sessionHash',h,'year',b->'year','revision',b->'revision','holidays',b->'holidays'));
 DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 IF COALESCE((r->>'ok')::boolean,false) THEN
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-company-holidays',left(who||' · '||(b->>'year'),200));
 END IF;
 RETURN r;
END $$;
COMMIT;
