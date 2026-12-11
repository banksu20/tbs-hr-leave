BEGIN;
CREATE TABLE IF NOT EXISTS tbs_kudos(
 id serial PRIMARY KEY,
 from_user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 to_user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 note text NOT NULL CHECK(length(note) BETWEEN 3 AND 300),
 created_at timestamptz NOT NULL DEFAULT now(),
 hidden_at timestamptz,
 hidden_by text,
 CHECK(from_user_id<>to_user_id)
);
CREATE INDEX IF NOT EXISTS tbs_kudos_to ON tbs_kudos(to_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS tbs_kudos_from ON tbs_kudos(from_user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS tbs_voice_summaries(
 month date PRIMARY KEY CHECK(extract(day FROM month)=1),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
 published_at timestamptz,
 published_by text,
 notified integer NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);

CREATE OR REPLACE FUNCTION tbs_line_job_wanted(payload jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT tbs_approval_request_id(payload) IS NOT NULL
  OR COALESCE(payload#>>'{messages,0,altText}',payload#>>'{messages,0,text}','') ~ '^(อนุมัติแล้ว / Approved|ไม่อนุมัติ / Leave rejected|Company SOP (added|updated) / ระเบียบบริษัท|Travel claim / เบิกค่าเดินทาง|HR monthly update / สรุปประจำเดือนจาก HR)';
$$;

CREATE OR REPLACE FUNCTION tbs_kudos_state(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object(
  'colleagues',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',e.user_id,'name',tbs_attendance_name(e.user_id),'department',e.department) ORDER BY e.department NULLS LAST,tbs_attendance_name(e.user_id)),'[]'::jsonb)
   FROM tbs_employees e WHERE COALESCE(e.status,'active')='active' AND e.user_id<>uid),
  'thanks',jsonb_build_object(
   'received',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',k.id,'from',tbs_attendance_name(k.from_user_id),'note',k.note,'at',k.created_at) ORDER BY k.created_at DESC),'[]'::jsonb)
    FROM (SELECT * FROM tbs_kudos WHERE to_user_id=uid AND hidden_at IS NULL ORDER BY created_at DESC LIMIT 20) k),
   'sent',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',k.id,'to',tbs_attendance_name(k.to_user_id),'note',k.note,'at',k.created_at) ORDER BY k.created_at DESC),'[]'::jsonb)
    FROM (SELECT * FROM tbs_kudos WHERE from_user_id=uid ORDER BY created_at DESC LIMIT 10) k),
   'monthReceived',(SELECT count(*) FROM tbs_kudos WHERE to_user_id=uid AND hidden_at IS NULL AND created_at>=date_trunc('month',now() AT TIME ZONE 'Asia/Bangkok') AT TIME ZONE 'Asia/Bangkok')),
  'summary',(SELECT jsonb_build_object('month',to_char(s.month,'YYYY-MM'),'body',s.body,'publishedAt',s.published_at)
   FROM tbs_voice_summaries s WHERE s.published_at IS NOT NULL ORDER BY s.month DESC LIMIT 1));
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_voice_employee_before_kudos(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_voice_employee(text,jsonb) RENAME TO tbs_voice_employee_before_kudos;
 END IF;
 IF to_regprocedure('tbs_voice_admin_before_kudos(text,jsonb,tbs_dashboard_accounts)') IS NULL THEN
  ALTER FUNCTION tbs_voice_admin(text,jsonb,tbs_dashboard_accounts) RENAME TO tbs_voice_admin_before_kudos;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_voice_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text; r jsonb; target text; note text; BEGIN
 IF operation='voice-thank' THEN
  uid:=tbs_resolve_employee(payload->>'accountId');
  IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
   RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
  END IF;
  IF NOT tbs_voice_access(uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Feedback is not open for your account yet.'); END IF;
  target:=payload->>'toUserId'; note:=btrim(COALESCE(payload->>'note',''));
  IF target IS NULL OR target=uid OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=target AND COALESCE(status,'active')='active') THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a colleague to thank.');
  END IF;
  IF length(note)<3 OR length(note)>300 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Say what they helped with (up to 300 characters).'); END IF;
  IF EXISTS(SELECT 1 FROM tbs_kudos WHERE from_user_id=uid AND to_user_id=target AND created_at>now()-interval '20 hours') THEN
   RETURN jsonb_build_object('ok',false,'statusCode',429,'error','You already thanked this person today. Try again tomorrow.');
  END IF;
  IF (SELECT count(*) FROM tbs_kudos WHERE from_user_id=uid AND created_at>now()-interval '1 day')>=10 THEN
   RETURN jsonb_build_object('ok',false,'statusCode',429,'error','You have sent a lot of thank-yous today. Try again tomorrow.');
  END IF;
  INSERT INTO tbs_kudos(from_user_id,to_user_id,note) VALUES(uid,target,note);
  operation:='voice-state';
 END IF;
 r:=tbs_voice_employee_before_kudos(operation,payload);
 IF COALESCE((r->>'ok')::boolean,false) AND COALESCE((r->>'access')::boolean,false) THEN
  uid:=COALESCE(uid,tbs_resolve_employee(payload->>'accountId'));
  r:=r||tbs_kudos_state(uid);
 END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_kudos_admin_json() RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH m AS (SELECT date_trunc('month',now() AT TIME ZONE 'Asia/Bangkok') AS this_m)
 SELECT jsonb_build_object(
  'thanks',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',k.id,'fromId',k.from_user_id,'from',tbs_attendance_name(k.from_user_id),'toId',k.to_user_id,'to',tbs_attendance_name(k.to_user_id),
     'toDepartment',e.department,'note',k.note,'at',k.created_at,'hidden',k.hidden_at IS NOT NULL,'hiddenBy',k.hidden_by) ORDER BY k.created_at DESC),'[]'::jsonb)
   FROM tbs_kudos k JOIN tbs_employees e ON e.user_id=k.to_user_id WHERE k.created_at>now()-interval '120 days'),
  'summaries',(SELECT COALESCE(jsonb_agg(jsonb_build_object('month',to_char(s.month,'YYYY-MM'),'body',s.body,'publishedAt',s.published_at,'publishedBy',s.published_by,'notified',s.notified,'updatedAt',s.updated_at,'updatedBy',s.updated_by) ORDER BY s.month DESC),'[]'::jsonb)
   FROM tbs_voice_summaries s WHERE s.month>=(SELECT this_m FROM m)-interval '12 months'),
  'monthStats',(SELECT jsonb_build_object('month',to_char(this_m,'YYYY-MM'),
    'received',(SELECT count(*) FROM tbs_voice_items i WHERE i.created_at>=this_m AT TIME ZONE 'Asia/Bangkok'),
    'closed',(SELECT count(*) FROM tbs_voice_items i WHERE i.status IN ('done','not_doing') AND i.replied_at>=this_m AT TIME ZONE 'Asia/Bangkok'),
    'thanks',(SELECT count(*) FROM tbs_kudos k WHERE k.hidden_at IS NULL AND k.created_at>=this_m AT TIME ZONE 'Asia/Bangkok')) FROM m));
$$;

CREATE OR REPLACE FUNCTION tbs_voice_admin(op text,b jsonb,actor tbs_dashboard_accounts) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; mon date; body text; s tbs_voice_summaries%ROWTYPE; n integer:=0; first_publish boolean; BEGIN
 IF op IN ('voice-thank-hide','voice-summary-save') AND actor.role NOT IN ('admin','ceo','hr') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted');
 END IF;
 IF op='voice-thank-hide' THEN
  IF jsonb_typeof(b->'hidden')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose hide or show.'); END IF;
  UPDATE tbs_kudos SET hidden_at=CASE WHEN (b->>'hidden')::boolean THEN COALESCE(hidden_at,now()) END,hidden_by=CASE WHEN (b->>'hidden')::boolean THEN actor.username END
   WHERE id=NULLIF(b->>'id','')::integer;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Thank-you not found.'); END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,CASE WHEN (b->>'hidden')::boolean THEN 'voice-thank-hide' ELSE 'voice-thank-show' END,b->>'id');
  r:=tbs_voice_overview(actor);
 ELSIF op='voice-summary-save' THEN
  IF COALESCE(b->>'month','')!~'^20[0-9]{2}-(0[1-9]|1[0-2])$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a month.'); END IF;
  mon:=to_date(b->>'month'||'-01','YYYY-MM-DD');
  IF mon>date_trunc('month',now() AT TIME ZONE 'Asia/Bangkok')::date OR mon<date_trunc('month',now() AT TIME ZONE 'Asia/Bangkok')::date-interval '12 months' THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose this month or one in the last year.');
  END IF;
  body:=btrim(COALESCE(b->>'body',''));
  IF length(body) NOT BETWEEN 1 AND 4000 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Write the summary (up to 4000 characters).'); END IF;
  SELECT * INTO s FROM tbs_voice_summaries WHERE month=mon FOR UPDATE;
  first_publish:=COALESCE((b->>'publish')::boolean,false) AND s.published_at IS NULL;
  INSERT INTO tbs_voice_summaries(month,body,updated_by,published_at,published_by) VALUES(mon,body,actor.username,CASE WHEN first_publish THEN now() END,CASE WHEN first_publish THEN actor.username END)
   ON CONFLICT(month) DO UPDATE SET body=EXCLUDED.body,updated_at=now(),updated_by=EXCLUDED.updated_by,
    published_at=COALESCE(tbs_voice_summaries.published_at,EXCLUDED.published_at),published_by=COALESCE(tbs_voice_summaries.published_by,EXCLUDED.published_by)
   RETURNING * INTO s;
  IF first_publish AND COALESCE((b->>'notify')::boolean,false) THEN
   INSERT INTO tbs_sync_jobs(kind,user_id,payload)
   SELECT 'line',e.user_id,jsonb_build_object('to',e.user_id,'messages',jsonb_build_array(jsonb_build_object('type','flex',
    'altText','HR monthly update / สรุปประจำเดือนจาก HR',
    'contents',jsonb_build_object('type','bubble','body',jsonb_build_object('type','box','layout','vertical','spacing','md','contents',jsonb_build_array(
     jsonb_build_object('type','text','text','สรุปประจำเดือนจาก HR / HR monthly update','weight','bold','color','#4F46E5','size','sm','wrap',true),
     jsonb_build_object('type','text','text',left(s.body,280)||CASE WHEN length(s.body)>280 THEN '…' ELSE '' END,'size','sm','color','#334155','wrap',true))),
    'footer',jsonb_build_object('type','box','layout','vertical','contents',jsonb_build_array(jsonb_build_object('type','button','style','primary','color','#4F46E5',
     'action',jsonb_build_object('type','uri','label','อ่านต่อ / Read','uri','https://liff.line.me/2008617589-89gR1Y3Y/voice'))))))))
   FROM tbs_employees e WHERE COALESCE(e.status,'active')='active' AND e.user_id ~ '^U[0-9a-f]{32}$' AND tbs_voice_access(e.user_id);
   GET DIAGNOSTICS n=ROW_COUNT;
   UPDATE tbs_voice_summaries SET notified=n WHERE month=mon;
  END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,CASE WHEN first_publish THEN 'voice-summary-publish' ELSE 'voice-summary-save' END,to_char(mon,'YYYY-MM'));
  r:=tbs_voice_overview(actor)||jsonb_build_object('notified',n);
 ELSE
  r:=tbs_voice_admin_before_kudos(op,b,actor);
 END IF;
 IF COALESCE((r->>'ok')::boolean,false) AND r ? 'settings' THEN r:=r||tbs_kudos_admin_json(); END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 writes text[]:=ARRAY['leave-create','leave-update','leave-delete','cancel-approve','cancel-reject','quota-save','employee-start-date','employee-retirement-archive','employee-retirement-restore','profile-save','rollover','employee-permanent-delete','delivery-retry','line-quota-save','intern-archive','intern-restore','intern-delete','intern-terms-save','intern-supervisor','intern-allowance','registration-activate','attendance-settings-save','attendance-person-save','attendance-fix-decide','voice-settings-save','voice-tester-save','voice-topic','voice-reply','voice-round-open','voice-round-close','voice-survey-save','hr-people-save','hr-sop-save','hr-sop-active','people-alerts-save','voice-thank-hide','voice-summary-save'];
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
  IF op='voice-thank-hide' THEN UPDATE tbs_kudos SET hidden_by=tag WHERE id=NULLIF(b->>'id','')::integer AND hidden_by=a.username; END IF;
  IF op='voice-summary-save' THEN UPDATE tbs_voice_summaries SET updated_by=tag,published_by=CASE WHEN published_by=a.username THEN tag ELSE published_by END WHERE month=to_date(b->>'month'||'-01','YYYY-MM-DD') AND updated_by=a.username; END IF;
  IF op='voice-survey-save' THEN UPDATE tbs_survey_edits SET edited_by=tag WHERE edited_by=a.username; END IF;
  IF COALESCE((r->>'ok')::boolean,false) AND NOT (op='rollover' AND b->>'action'='preview') THEN
   INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
    left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'requestId',''),NULLIF(b->>'userId',''),NULLIF(b->>'year',''),NULLIF(b->>'sourceYear',''),NULLIF(b->>'confirmation',''),NULLIF(b->>'code',''),NULLIF(b->>'ids',''),NULLIF(b->>'month',''),who),300));
  END IF;
 END IF;
 RETURN r;
END $$;
COMMIT;
