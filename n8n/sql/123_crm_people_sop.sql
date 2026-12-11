BEGIN;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 writes text[]:=ARRAY['leave-create','leave-update','leave-delete','cancel-approve','cancel-reject','quota-save','employee-start-date','employee-retirement-archive','employee-retirement-restore','profile-save','rollover','employee-permanent-delete','delivery-retry','line-quota-save','intern-archive','intern-restore','intern-delete','intern-terms-save','intern-supervisor','intern-allowance','registration-activate','attendance-settings-save','attendance-person-save','attendance-fix-decide','voice-settings-save','voice-tester-save','voice-topic','voice-reply','voice-round-open','voice-round-close','voice-survey-save','hr-people-save','hr-sop-save','hr-sop-active','people-alerts-save'];
 a tbs_dashboard_accounts%ROWTYPE; h text; r jsonb; tag text; BEGIN
 IF op IS NULL OR NOT (op=ANY(writes) OR op IN ('data','history','cancel-list','employee-retirement-list','evidence-list','evidence-download','delivery-status','intern-terms-list','registration-list','attendance-overview','attendance-photo','voice-overview','hr-people','hr-sops','people-alerts')) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted');
 END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 IF op=ANY(writes) THEN PERFORM set_config('app.tbs_actor_label',tag,true); END IF;
 IF op='quota-save' THEN
  r:=tbs_update_quota(b);
 ELSIF op='rollover' THEN
  r:=tbs_rollover(b);
 ELSIF op IN ('evidence-list','evidence-download') THEN
  h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
  INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
  r:=tbs_evidence(jsonb_build_object('sessionHash',h,'action',CASE op WHEN 'evidence-list' THEN 'list' ELSE 'download' END,'requestId',b->>'requestId','id',b->>'id'));
  DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 ELSIF op IN ('intern-terms-list','intern-terms-save','intern-supervisor','intern-allowance','registration-list','registration-activate') THEN
  h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
  INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
  IF op LIKE 'registration-%' THEN
   r:=tbs_registration((b-'sessionHash'-'accountId'-'pictureUrl')||jsonb_build_object('sessionHash',h,'action',CASE op WHEN 'registration-list' THEN 'list' ELSE 'activate' END));
  ELSE
   r:=tbs_policy_admin((b-'sessionHash')||jsonb_build_object('sessionHash',h,'action',CASE op WHEN 'intern-terms-list' THEN 'list' WHEN 'intern-terms-save' THEN 'save' WHEN 'intern-supervisor' THEN 'supervisor' ELSE 'allowance' END));
  END IF;
  DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 ELSIF op='profile-save' AND b ? 'empNo' AND EXISTS(SELECT 1 FROM tbs_employees x WHERE x.tbs_id=(b->>'empNo')::int AND x.user_id<>b->>'userId' AND x.employment_type='employee') THEN
  r:=jsonb_build_object('ok',false,'statusCode',409,'error','That employee code is already used.');
 ELSIF op='profile-save' THEN
  BEGIN
   UPDATE tbs_employees SET
    tbs_id=COALESCE((b->>'empNo')::int,tbs_id),
    first_name=COALESCE(split_part(b->>'name',' ',1),first_name),
    last_name=CASE WHEN b->>'name' IS NULL THEN last_name WHEN strpos(b->>'name',' ')=0 THEN '' ELSE substr(b->>'name',strpos(b->>'name',' ')+1) END,
    nickname=COALESCE(b->>'nickname',nickname),
    department=COALESCE(b->>'department',department)
   WHERE user_id=b->>'userId' AND employment_type='employee';
   r:=CASE WHEN FOUND THEN jsonb_build_object('ok',true) ELSE jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found') END;
  EXCEPTION WHEN unique_violation THEN
   r:=jsonb_build_object('ok',false,'statusCode',409,'error','That employee code is already used.');
  END;
 ELSE
 h:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
 INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES(h,a.id,a.version,now()+interval '1 minute');
 r:=tbs_dashboard_auth((payload-'crmUser'-'sessionHash')||jsonb_build_object('sessionHash',h,'body',b));
 DELETE FROM tbs_dashboard_sessions WHERE token_hash=h;
 END IF;
 IF op=ANY(writes) THEN
  UPDATE tbs_change_history SET actor=tag WHERE actor=a.username OR actor LIKE a.username||' · %';
  IF op='attendance-fix-decide' THEN UPDATE tbs_attendance_fixes SET decided_by=tag WHERE id=NULLIF(b->>'id','')::integer AND decided_by=a.username; END IF;
  IF op='attendance-person-save' THEN UPDATE tbs_attendance_people SET updated_by=tag WHERE user_id=b->>'userId' AND updated_by=a.username; END IF;
  IF op='attendance-settings-save' THEN UPDATE tbs_attendance_settings SET updated_by=tag WHERE singleton AND updated_by=a.username; END IF;
  IF op='voice-settings-save' THEN UPDATE tbs_voice_settings SET updated_by=tag WHERE singleton AND updated_by=a.username; END IF;
  IF op='voice-tester-save' THEN UPDATE tbs_voice_testers SET added_by=tag WHERE added_by=a.username; END IF;
  IF op='voice-reply' THEN UPDATE tbs_voice_items SET replied_by=tag WHERE replied_by=a.username; END IF;
  IF op='voice-round-open' THEN UPDATE tbs_survey_rounds SET opened_by=tag WHERE opened_by=a.username; END IF;
  IF op IN ('hr-sop-save','hr-sop-active') THEN UPDATE tbs_sop_docs SET updated_by=tag WHERE id=COALESCE(NULLIF(b->>'id','')::integer,(r->>'id')::integer) AND updated_by=a.username; END IF;
  IF op='people-alerts-save' THEN UPDATE tbs_people_alert_settings SET updated_by=tag WHERE singleton AND updated_by=a.username; END IF;
  IF op='voice-survey-save' THEN UPDATE tbs_survey_edits SET edited_by=tag WHERE edited_by=a.username; END IF;
  IF COALESCE((r->>'ok')::boolean,false) AND NOT (op='rollover' AND b->>'action'='preview') THEN
   INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
    left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'requestId',''),NULLIF(b->>'userId',''),NULLIF(b->>'year',''),NULLIF(b->>'sourceYear',''),NULLIF(b->>'confirmation',''),NULLIF(b->>'code',''),NULLIF(b->>'ids',''),who),300));
  END IF;
 END IF;
 RETURN r;
END $$;
COMMIT;
