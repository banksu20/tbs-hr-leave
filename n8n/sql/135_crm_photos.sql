BEGIN;
DO $$ BEGIN
 IF to_regprocedure('tbs_crm_hr_before_photos(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_photos;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE who text:=btrim(COALESCE(payload->>'crmUser','')); BEGIN
 IF payload->>'operation' IS DISTINCT FROM 'photos' THEN RETURN tbs_crm_hr_before_photos(payload); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 IF NOT EXISTS(SELECT 1 FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.');
 END IF;
 RETURN jsonb_build_object('ok',true,'photos',COALESCE((SELECT jsonb_object_agg(user_id,url) FROM (
  SELECT e.user_id,e.picture_url url FROM tbs_employees e WHERE e.picture_url ~ '^https://'
  UNION ALL
  SELECT r.user_id,r.picture_url FROM tbs_registrations r WHERE r.picture_url ~ '^https://' AND NOT EXISTS(SELECT 1 FROM tbs_employees e WHERE e.user_id=r.user_id AND e.picture_url ~ '^https://')
 ) p),'{}'::jsonb));
END $$;
COMMIT;
