BEGIN;
ALTER TABLE tbs_intern_terms ADD COLUMN IF NOT EXISTS annual_total numeric CHECK(annual_total IS NULL OR annual_total BETWEEN 0 AND 365);
ALTER TABLE tbs_intern_terms ADD COLUMN IF NOT EXISTS sick_total numeric CHECK(sick_total IS NULL OR sick_total BETWEEN 0 AND 365);
ALTER TABLE tbs_intern_terms ADD COLUMN IF NOT EXISTS personal_total numeric CHECK(personal_total IS NULL OR personal_total BETWEEN 0 AND 365);
CREATE OR REPLACE FUNCTION tbs_paid_sick_policy() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' AND NEW.sick_total IS NULL AND NEW.year>=2026 AND EXISTS(SELECT 1 FROM tbs_sick_notification_settings WHERE activated_at IS NOT NULL) THEN NEW.sick_total:=30; END IF;
 RETURN NEW;
END $$;
DO $$
DECLARE d text; n text;
BEGIN
 d:=pg_get_functiondef('tbs_leave_balance_fulltime(text,integer,text,date[],numeric,integer)'::regprocedure);
 n:=replace(d,'WHEN kind=''annual'' THEN q.annual_total ELSE 30 END;','WHEN kind=''annual'' THEN q.annual_total WHEN kind=''sick'' THEN COALESCE(q.sick_total,30) ELSE 30 END;');
 IF n=d THEN RAISE EXCEPTION 'tbs_leave_balance_fulltime sick allowance not found'; END IF;
 EXECUTE n;
 SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname='tbs_leave_balance';
 n:=replace(d,' allowance:=CASE WHEN kind=''personal'' THEN 3 WHEN',' allowance:=CASE WHEN kind=''personal'' THEN COALESCE(terms.personal_total,3) WHEN kind=''sick'' AND terms.sick_total IS NOT NULL THEN terms.sick_total WHEN kind=''annual'' AND terms.annual_total IS NOT NULL THEN terms.annual_total WHEN');
 IF n=d THEN RAISE EXCEPTION 'tbs_leave_balance intern allowance not found'; END IF;
 EXECUTE n;
 IF to_regprocedure('tbs_policy_admin_before_allowance(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_policy_admin(jsonb) RENAME TO tbs_policy_admin_before_allowance;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_policy_admin(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE actor tbs_dashboard_accounts%ROWTYPE; uid text:=payload->>'userId'; v numeric[]; BEGIN
 IF payload->>'action' IS DISTINCT FROM 'allowance' THEN RETURN tbs_policy_admin_before_allowance(payload); END IF;
 SELECT * INTO actor FROM tbs_dashboard_actor(payload->>'sessionHash');
 IF actor.id IS NULL OR actor.role NOT IN ('admin','ceo','hr') THEN RETURN jsonb_build_object('ok',false,'statusCode',401,'error','Sign in required'); END IF;
 v:=ARRAY[NULLIF(payload->>'annualTotal','')::numeric,NULLIF(payload->>'sickTotal','')::numeric,NULLIF(payload->>'personalTotal','')::numeric];
 IF EXISTS(SELECT 1 FROM unnest(v) x WHERE x<0 OR x>365 OR x*4<>floor(x*4)) THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Use nonnegative quarter days.'); END IF;
 UPDATE tbs_intern_terms SET annual_total=v[1],sick_total=v[2],personal_total=v[3] WHERE user_id=uid;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Save the internship dates first.'); END IF;
 INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'intern-allowance',uid);
 RETURN jsonb_build_object('ok',true);
EXCEPTION WHEN invalid_text_representation THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Use nonnegative quarter days.');
END $$;
COMMIT;
