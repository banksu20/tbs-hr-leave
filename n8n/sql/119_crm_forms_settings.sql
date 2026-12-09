BEGIN;
UPDATE tbs_dashboard_accounts SET role='hr' WHERE username='crm' AND role='accounting';

CREATE OR REPLACE FUNCTION tbs_crm_accounting(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; h text; r jsonb; tag text; BEGIN
 IF op IS NULL OR op NOT IN ('travel-trips','travel-trip','travel-receipt','travel-decide','travel-mark','travel-payout','travel-payout-paid',
  'travel-trip-form','travel-trip-form-save','travel-trip-form-reset','travel-trip-form-email','travel-settings','travel-settings-save','travel-access-save') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted');
 END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','Travel claims are not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
 INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
 r:=tbs_dashboard_auth(jsonb_build_object('operation',op,'sessionHash',h,'body',b));
 DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 IF COALESCE((r->>'ok')::boolean,false) AND op IN ('travel-decide','travel-mark','travel-payout-paid','travel-trip-form-save','travel-trip-form-reset','travel-trip-form-email','travel-settings-save','travel-access-save') THEN
  IF op='travel-decide' THEN UPDATE tbs_trips SET decided_by=tag WHERE id=NULLIF(b->>'id','')::integer; END IF;
  IF op='travel-trip-form-save' THEN
   UPDATE tbs_travel_trip_forms SET updated_by=tag WHERE trip_id=NULLIF(b->>'tripId','')::integer;
   IF r ? 'saved' AND jsonb_typeof(r->'saved')='object' THEN r:=jsonb_set(r,'{saved,updatedBy}',to_jsonb(tag)); END IF;
  END IF;
  IF op='travel-settings-save' THEN UPDATE tbs_travel_settings SET updated_by=tag WHERE singleton; END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
   left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'tripId',''),NULLIF(b->>'month',''),NULLIF(b->>'userId',''),who),300));
 END IF;
 IF op IN ('travel-trip-form','travel-trip-form-save','travel-trip-form-reset','travel-trip-form-email') AND jsonb_typeof(r->'lastEmail')='object' AND (r#>>'{lastEmail,by}')='crm' THEN
  r:=jsonb_set(r,'{lastEmail,by}',COALESCE((SELECT to_jsonb(split_part(x.target,' · ',array_length(string_to_array(x.target,' · '),1)))
   FROM tbs_dashboard_account_audit x WHERE x.actor_id=a.id AND x.action='crm-travel-trip-form-email' AND x.target LIKE (b->>'tripId')||' · %' ORDER BY x.created_at DESC LIMIT 1),'"CRM"'::jsonb));
 END IF;
 RETURN r;
END $$;
COMMIT;
