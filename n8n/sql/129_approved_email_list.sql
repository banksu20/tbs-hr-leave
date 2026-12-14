BEGIN;
ALTER TABLE tbs_approved_leave_email_settings ADD COLUMN IF NOT EXISTS updated_by text;

CREATE OR REPLACE FUNCTION tbs_approved_email_view() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,
  'emails',COALESCE((SELECT jsonb_agg(lower(btrim(x)) ORDER BY n) FROM jsonb_array_elements_text(recipients) WITH ORDINALITY e(x,n) WHERE btrim(x)<>''),'[]'::jsonb),
  'updatedAt',updated_at,'updatedBy',updated_by)
 FROM tbs_approved_leave_email_settings WHERE singleton;
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_crm_hr_before_approved_email(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_approved_email;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 aid uuid; mails text[]; tag text; BEGIN
 IF op IS NULL OR op NOT IN ('approved-email','approved-email-save') THEN RETURN tbs_crm_hr_before_approved_email(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF aid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 INSERT INTO tbs_approved_leave_email_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
 IF op='approved-email' THEN RETURN tbs_approved_email_view(); END IF;
 IF jsonb_typeof(b->'emails') IS DISTINCT FROM 'array' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the emails.'); END IF;
 mails:=ARRAY(SELECT lower(btrim(x)) FROM jsonb_array_elements_text(b->'emails') WITH ORDINALITY e(x,n) WHERE btrim(x)<>'' GROUP BY lower(btrim(x)) ORDER BY min(n));
 IF cardinality(mails)>10 OR EXISTS(SELECT 1 FROM unnest(mails) m WHERE m !~ '^[^@\s,]+@[^@\s,]+\.[^@\s,]+$' OR length(m)>200) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the emails.');
 END IF;
 tag:=left('CRM · '||who,120);
 UPDATE tbs_approved_leave_email_settings SET recipients=to_jsonb(mails),updated_at=now(),updated_by=tag WHERE singleton;
 INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(aid,'crm-approved-email-save',left(concat_ws(' · ',cardinality(mails)::text||' emails',who),300));
 RETURN tbs_approved_email_view();
END $$;
COMMIT;
