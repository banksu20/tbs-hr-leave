BEGIN;
CREATE INDEX IF NOT EXISTS tbs_history_actor ON tbs_change_history(actor);

CREATE TABLE IF NOT EXISTS tbs_matrix_snapshots(
 round_id integer NOT NULL REFERENCES tbs_survey_rounds(id) ON DELETE CASCADE,
 code text NOT NULL REFERENCES tbs_matrix_defs(code) ON DELETE CASCADE,
 saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(round_id,code)
);
CREATE TABLE IF NOT EXISTS tbs_matrix_results(
 round_id integer NOT NULL,
 code text NOT NULL,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 name text,
 department text,
 sh numeric, sv numeric, oh numeric, ov numeric, onum integer, dh numeric, dn integer,
 bh numeric NOT NULL, bv numeric NOT NULL,
 PRIMARY KEY(round_id,code,user_id),
 FOREIGN KEY(round_id,code) REFERENCES tbs_matrix_snapshots(round_id,code) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS tbs_matrix_results_user ON tbs_matrix_results(user_id,code);

CREATE TABLE IF NOT EXISTS tbs_matrix_adjust_log(
 id serial PRIMARY KEY,
 round_id integer NOT NULL,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 axis text NOT NULL,
 delta smallint NOT NULL CHECK(delta IN (-1,0,1)),
 reason text,
 set_by text,
 at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION tbs_matrix_adjust_log_trg() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF TG_OP='DELETE' THEN
  INSERT INTO tbs_matrix_adjust_log(round_id,user_id,axis,delta,reason,set_by) VALUES(OLD.round_id,OLD.user_id,OLD.axis,0,NULL,NULLIF(current_setting('app.tbs_actor_label',true),''));
  RETURN OLD;
 END IF;
 INSERT INTO tbs_matrix_adjust_log(round_id,user_id,axis,delta,reason,set_by) VALUES(NEW.round_id,NEW.user_id,NEW.axis,NEW.delta,NEW.reason,NEW.set_by);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tbs_matrix_adjust_log ON tbs_matrix_adjust;
CREATE TRIGGER tbs_matrix_adjust_log AFTER INSERT OR UPDATE OR DELETE ON tbs_matrix_adjust FOR EACH ROW EXECUTE FUNCTION tbs_matrix_adjust_log_trg();

CREATE OR REPLACE FUNCTION tbs_matrix_live(d tbs_matrix_defs,rid integer)
RETURNS TABLE(user_id text,sh numeric,sv numeric,oh numeric,ov numeric,onum integer,dh numeric,dn integer,bh numeric,bv numeric) LANGUAGE sql STABLE AS $$
 WITH s AS (SELECT about FROM tbs_surveys WHERE code=d.survey_code),
 r AS (SELECT * FROM tbs_survey_rounds WHERE id=rid AND code=d.survey_code),
 win AS (SELECT COALESCE((SELECT max(p.closed_at) FROM tbs_survey_rounds p WHERE p.code=r.code AND p.id<r.id AND p.closed_at IS NOT NULL),
   r.opened_at-CASE d.frequency WHEN 'monthly' THEN interval '1 month' WHEN 'quarterly' THEN interval '3 months' WHEN 'half' THEN interval '6 months' ELSE interval '12 months' END) t0,
   COALESCE(r.closed_at,'infinity'::timestamptz) t1 FROM r),
 resp AS (SELECT x.user_id,x.about_user_id,(CASE WHEN d.swap THEN x.y ELSE x.x END)::numeric h,(CASE WHEN d.swap THEN x.x ELSE x.y END)::numeric v
  FROM tbs_survey_responses x JOIN r ON r.id=x.round_id),
 selfp AS (SELECT resp.user_id,h,v FROM resp WHERE (SELECT about FROM s)='self'),
 oth AS (SELECT about_user_id AS user_id,round(avg(h),2) h,round(avg(v),2) v,count(*)::int n FROM resp
  WHERE (SELECT about FROM s)='lead' AND about_user_id IS NOT NULL GROUP BY 1),
 peer AS (SELECT e.user_id,COALESCE((SELECT ro.role FROM tbs_employee_roles ro WHERE ro.user_id=e.user_id ORDER BY ro.time_share DESC,ro.role LIMIT 1),NULLIF(e.department,''),'all') grp
  FROM tbs_employees e WHERE COALESCE(e.status,'active')='active'),
 peer2 AS (SELECT peer.user_id,CASE WHEN count(*) OVER (PARTITION BY grp)>=3 THEN grp ELSE 'all' END grp FROM peer),
 kc AS (SELECT p.user_id,p.grp,(SELECT count(*) FROM tbs_kudos k,win WHERE k.to_user_id=p.user_id AND k.hidden_at IS NULL AND k.created_at>=win.t0 AND k.created_at<win.t1)::int n
  FROM peer2 p WHERE d.code='M3' AND EXISTS(SELECT 1 FROM r)),
 kr AS (SELECT kc.user_id,n,rank() OVER (PARTITION BY grp ORDER BY n)-1 lo,count(*) OVER (PARTITION BY grp,n) eq,count(*) OVER (PARTITION BY grp) tot FROM kc),
 dat AS (SELECT kr.user_id,n,round(CASE WHEN tot<=1 THEN 3 ELSE 1+4*(lo+(eq-1)/2.0)/(tot-1) END,2) h FROM kr),
 ids AS (SELECT selfp.user_id FROM selfp UNION SELECT oth.user_id FROM oth)
 SELECT i.user_id,sp.h,sp.v,o.h,o.v,o.n,dt.h,dt.n,
  round((SELECT avg(z) FROM unnest(ARRAY[sp.h,o.h,dt.h]) z),2),round((SELECT avg(z) FROM unnest(ARRAY[sp.v,o.v]) z),2)
 FROM ids i LEFT JOIN selfp sp ON sp.user_id=i.user_id LEFT JOIN oth o ON o.user_id=i.user_id LEFT JOIN dat dt ON dt.user_id=i.user_id;
$$;

CREATE OR REPLACE FUNCTION tbs_matrix_snapshot(rid integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE d tbs_matrix_defs%ROWTYPE; n integer:=0; BEGIN
 FOR d IN SELECT md.* FROM tbs_matrix_defs md JOIN tbs_survey_rounds r ON r.code=md.survey_code WHERE r.id=rid AND r.closed_at IS NOT NULL LOOP
  IF NOT EXISTS(SELECT 1 FROM tbs_matrix_snapshots WHERE round_id=rid AND code=d.code) THEN
   INSERT INTO tbs_matrix_snapshots(round_id,code) VALUES(rid,d.code);
   INSERT INTO tbs_matrix_results(round_id,code,user_id,name,department,sh,sv,oh,ov,onum,dh,dn,bh,bv)
    SELECT rid,d.code,l.user_id,tbs_attendance_name(l.user_id),e.department,l.sh,l.sv,l.oh,l.ov,l.onum,l.dh,l.dn,l.bh,l.bv
    FROM tbs_matrix_live(d,rid) l JOIN tbs_employees e ON e.user_id=l.user_id WHERE l.bh IS NOT NULL AND l.bv IS NOT NULL;
   n:=n+1;
  END IF;
 END LOOP;
 RETURN n;
END $$;
CREATE OR REPLACE FUNCTION tbs_matrix_round_closed() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF NEW.closed_at IS NOT NULL AND OLD.closed_at IS NULL THEN PERFORM tbs_matrix_snapshot(NEW.id); END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tbs_matrix_round_closed ON tbs_survey_rounds;
CREATE TRIGGER tbs_matrix_round_closed AFTER UPDATE OF closed_at ON tbs_survey_rounds FOR EACH ROW EXECUTE FUNCTION tbs_matrix_round_closed();
SELECT tbs_matrix_snapshot(id) FROM tbs_survey_rounds WHERE closed_at IS NOT NULL;

CREATE OR REPLACE FUNCTION tbs_matrix_cycles(d tbs_matrix_defs) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH r AS (SELECT * FROM tbs_survey_rounds WHERE code=d.survey_code ORDER BY id DESC LIMIT 8),
 pts AS (
  SELECT s.round_id,s.user_id,s.name,s.department,s.sh,s.sv,s.oh,s.ov,s.onum,s.dh,s.dn,s.bh,s.bv
   FROM tbs_matrix_results s JOIN r ON r.id=s.round_id WHERE s.code=d.code
  UNION ALL
  SELECT r.id,l.user_id,tbs_attendance_name(l.user_id),e.department,l.sh,l.sv,l.oh,l.ov,l.onum,l.dh,l.dn,l.bh,l.bv
   FROM r CROSS JOIN LATERAL tbs_matrix_live(d,r.id) l JOIN tbs_employees e ON e.user_id=l.user_id
   WHERE l.bh IS NOT NULL AND l.bv IS NOT NULL AND NOT EXISTS(SELECT 1 FROM tbs_matrix_snapshots x WHERE x.round_id=r.id AND x.code=d.code)),
 adj AS (SELECT a.round_id,a.user_id,
   sum(a.delta) FILTER (WHERE a.axis='h') dh,sum(a.delta) FILTER (WHERE a.axis='v') dv,
   max(a.reason) FILTER (WHERE a.axis='h') rh,max(a.reason) FILTER (WHERE a.axis='v') rv,
   max(a.set_by) FILTER (WHERE a.axis='h') bh,max(a.set_by) FILTER (WHERE a.axis='v') bv
  FROM tbs_matrix_adjust a JOIN r ON r.id=a.round_id GROUP BY 1,2),
 fin AS (SELECT p.*,a.dh adh,a.dv adv,a.rh,a.rv,a.bh byh,a.bv byv,
   round(least(5,greatest(1,p.bh+COALESCE(a.dh,0))),2) fh,round(least(5,greatest(1,p.bv+COALESCE(a.dv,0))),2) fv
  FROM pts p LEFT JOIN adj a ON a.round_id=p.round_id AND a.user_id=p.user_id)
 SELECT COALESCE(jsonb_agg(jsonb_build_object('roundId',r.id,'openedAt',r.opened_at,'closedAt',r.closed_at,
   'org',(SELECT jsonb_build_object('h',round(avg(f.fh),2),'v',round(avg(f.fv),2),'n',count(*)) FROM fin f WHERE f.round_id=r.id HAVING count(*)>0),
   'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('userId',f.user_id,'name',f.name,'department',f.department,'h',f.fh,'v',f.fv,
     'self',CASE WHEN f.sh IS NOT NULL THEN jsonb_build_object('h',f.sh,'v',f.sv) END,
     'others',CASE WHEN f.oh IS NOT NULL THEN jsonb_build_object('h',f.oh,'v',f.ov,'n',f.onum) END,
     'data',CASE WHEN f.dh IS NOT NULL THEN jsonb_build_object('h',f.dh,'thanks',f.dn) END,
     'adjust',CASE WHEN f.adh IS NOT NULL OR f.adv IS NOT NULL THEN jsonb_build_object('h',f.adh,'v',f.adv,'reasonH',f.rh,'reasonV',f.rv,'byH',f.byh,'byV',f.byv) END)
     ORDER BY f.department NULLS LAST,f.name),'[]'::jsonb)
    FROM fin f WHERE f.round_id=r.id))
  ORDER BY r.id DESC),'[]'::jsonb) FROM r;
$$;

CREATE OR REPLACE FUNCTION tbs_matrix_mine(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT COALESCE(jsonb_agg(m ORDER BY (m->>'sort')::int),'[]'::jsonb) FROM (
  SELECT jsonb_build_object('code',d.code,'sort',d.sort,'titleEn',d.title_en,'titleTh',d.title_th,'hEn',d.h_en,'hTh',d.h_th,'vEn',d.v_en,'vTh',d.v_th,'boxes',d.boxes,
   'path',(SELECT COALESCE(jsonb_agg(jsonb_build_object('roundId',s.round_id,'openedAt',r.opened_at,
      'h',round(least(5,greatest(1,s.bh+COALESCE(a.ah,0))),2),'v',round(least(5,greatest(1,s.bv+COALESCE(a.av,0))),2)) ORDER BY s.round_id),'[]'::jsonb)
     FROM tbs_matrix_results s JOIN tbs_survey_rounds r ON r.id=s.round_id
     LEFT JOIN LATERAL (SELECT sum(x.delta) FILTER (WHERE x.axis='h') ah,sum(x.delta) FILTER (WHERE x.axis='v') av FROM tbs_matrix_adjust x WHERE x.round_id=s.round_id AND x.user_id=s.user_id) a ON true
     WHERE s.code=d.code AND s.user_id=uid AND (s.onum IS NULL OR s.onum>=3)),
   'goal',(SELECT jsonb_build_object('h',g.h,'v',g.v,'note',g.note) FROM tbs_matrix_goals g WHERE g.code=d.code AND g.user_id=uid)) m
  FROM tbs_matrix_defs d WHERE d.active AND d.survey_code IS NOT NULL) x
 WHERE jsonb_array_length(m->'path')>0 OR m->'goal' IS NOT NULL AND jsonb_typeof(m->'goal')<>'null';
$$;

CREATE OR REPLACE FUNCTION tbs_voice_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; uid text; BEGIN
 IF operation IN ('voice-thank','voice-send','voice-answer') THEN PERFORM pg_advisory_xact_lock(hashtext('tbs-voice:'||COALESCE(payload->>'accountId',''))); END IF;
 r:=tbs_voice_employee_before_matrix(operation,payload);
 IF COALESCE((r->>'ok')::boolean,false) AND COALESCE((r->>'access')::boolean,false) THEN
  uid:=tbs_resolve_employee(payload->>'accountId');
  r:=r||jsonb_build_object('matrices',tbs_matrix_mine(uid),
   'team',(SELECT jsonb_build_object('roundId',rd.id,'count',count(*),'x',round(avg(x.x),2),'y',round(avg(x.y),2))
    FROM tbs_survey_responses x JOIN tbs_survey_rounds rd ON rd.id=x.round_id
    WHERE rd.code='G2' AND x.about_user_id=uid AND rd.closed_at IS NOT NULL
     AND rd.id=(SELECT max(r2.id) FROM tbs_survey_rounds r2 JOIN tbs_survey_responses x2 ON x2.round_id=r2.id WHERE r2.code='G2' AND r2.closed_at IS NOT NULL AND x2.about_user_id=uid)
    GROUP BY rd.id HAVING count(*)>=3));
 END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 writes text[]:=ARRAY['leave-create','leave-update','leave-delete','cancel-approve','cancel-reject','quota-save','employee-start-date','employee-retirement-archive','employee-retirement-restore','profile-save','rollover','employee-permanent-delete','delivery-retry','line-quota-save','intern-archive','intern-restore','intern-delete','intern-terms-save','intern-supervisor','intern-allowance','registration-activate','attendance-settings-save','attendance-person-save','attendance-fix-decide','voice-settings-save','voice-tester-save','voice-topic','voice-reply','voice-round-open','voice-round-close','voice-survey-save','hr-people-save','hr-sop-save','hr-sop-active','people-alerts-save','voice-thank-hide','voice-summary-save','matrix-def-save','matrix-goal-save','matrix-adjust'];
 a tbs_dashboard_accounts%ROWTYPE; h text; r jsonb; tag text; BEGIN
 IF op IS NULL OR NOT (op=ANY(writes) OR op IN ('data','history','cancel-list','employee-retirement-list','evidence-list','evidence-download','delivery-status','intern-terms-list','registration-list','attendance-overview','attendance-photo','voice-overview','hr-people','hr-sops','people-alerts','matrix-overview')) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted');
 END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 IF op LIKE 'matrix-%' AND COALESCE(payload->>'crmRole','')<>'hr' THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Only HR can see matrix results.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 IF op=ANY(writes) THEN PERFORM set_config('app.tbs_actor_label',tag,true); END IF;
 IF op LIKE 'matrix-%' THEN
  r:=tbs_matrix_admin(op,b,tag);
 ELSIF op='quota-save' THEN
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
  IF op='voice-summary-save' AND COALESCE((r->>'ok')::boolean,false) THEN UPDATE tbs_voice_summaries SET updated_by=tag,published_by=CASE WHEN published_by=a.username THEN tag ELSE published_by END WHERE month=to_date(b->>'month'||'-01','YYYY-MM-DD') AND updated_by=a.username; END IF;
  IF op='voice-survey-save' THEN UPDATE tbs_survey_edits SET edited_by=tag WHERE edited_by=a.username; END IF;
  IF COALESCE((r->>'ok')::boolean,false) AND NOT (op='rollover' AND b->>'action'='preview') THEN
   INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
    left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'requestId',''),NULLIF(b->>'userId',''),NULLIF(b->>'year',''),NULLIF(b->>'sourceYear',''),NULLIF(b->>'confirmation',''),NULLIF(b->>'code',''),NULLIF(b->>'ids',''),NULLIF(b->>'month',''),NULLIF(b->>'roundId',''),NULLIF(b->>'axis',''),who),300));
  END IF;
 END IF;
 RETURN r;
END $$;
COMMIT;
