BEGIN;
CREATE TABLE IF NOT EXISTS tbs_voice_items_removed(
 id serial PRIMARY KEY,
 item_id integer NOT NULL,
 user_id text,
 snapshot jsonb NOT NULL,
 removed_by text NOT NULL,
 removed_at timestamptz NOT NULL DEFAULT now()
);

DO $$ BEGIN
 IF to_regprocedure('tbs_crm_hr_before_voice_delete(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_voice_delete;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 aid uuid; tag text; item tbs_voice_items%ROWTYPE; BEGIN
 IF op IS DISTINCT FROM 'voice-delete' THEN RETURN tbs_crm_hr_before_voice_delete(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF aid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 IF COALESCE(b->>'id','') !~ '^\d{1,9}$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the item.'); END IF;
 SELECT * INTO item FROM tbs_voice_items WHERE id=(b->>'id')::int FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','This item is already gone.'); END IF;
 tag:=left('CRM · '||who,120);
 INSERT INTO tbs_voice_items_removed(item_id,user_id,snapshot,removed_by) VALUES(item.id,item.user_id,to_jsonb(item),tag);
 DELETE FROM tbs_voice_items WHERE id=item.id;
 INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(aid,'crm-voice-delete',left(concat_ws(' · ','item '||item.id,who),300));
 RETURN jsonb_build_object('ok',true,'deleted',item.id);
END $$;
COMMIT;
