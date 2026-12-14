BEGIN;
CREATE TABLE IF NOT EXISTS tbs_group_health_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 weights jsonb NOT NULL DEFAULT '{"reply":30,"pending":20,"contact":20,"mood":20,"report":10}',
 report_days smallint NOT NULL DEFAULT 30 CHECK(report_days BETWEEN 7 AND 180),
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);
INSERT INTO tbs_group_health_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_line_staff_links(
 name text PRIMARY KEY CHECK(length(name) BETWEEN 1 AND 120),
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 set_by text,
 set_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tbs_group_health_month(
 month date NOT NULL CHECK(month=date_trunc('month',month)::date),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 user_id text REFERENCES tbs_employees(user_id) ON DELETE SET NULL,
 groups smallint NOT NULL CHECK(groups>=0),
 health numeric(4,1) CHECK(health BETWEEN 0 AND 100),
 within60 smallint CHECK(within60 BETWEEN 0 AND 100),
 replies integer NOT NULL DEFAULT 0 CHECK(replies>=0),
 waiting smallint NOT NULL DEFAULT 0 CHECK(waiting>=0),
 other_replies integer NOT NULL DEFAULT 0 CHECK(other_replies>=0),
 as_of date,
 saved_at timestamptz NOT NULL DEFAULT now(),
 saved_by text,
 PRIMARY KEY(month,name)
);
CREATE INDEX IF NOT EXISTS tbs_group_health_month_user ON tbs_group_health_month(user_id,month);

ALTER TABLE tbs_matrix_results ADD COLUMN IF NOT EXISTS dv numeric;
ALTER TABLE tbs_matrix_results ADD COLUMN IF NOT EXISTS dr integer;
ALTER TABLE tbs_matrix_results ADD COLUMN IF NOT EXISTS dg numeric;

DROP FUNCTION IF EXISTS tbs_matrix_live(tbs_matrix_defs,integer);
CREATE FUNCTION tbs_matrix_live(d tbs_matrix_defs,rid integer)
RETURNS TABLE(user_id text,sh numeric,sv numeric,oh numeric,ov numeric,onum integer,dh numeric,dn integer,bh numeric,bv numeric,dv numeric,dr integer,dg numeric) LANGUAGE sql STABLE AS $$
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
 kdat AS (SELECT kr.user_id,n,CASE WHEN tot<=1 THEN 3 ELSE 1+4*(lo+(eq-1)/2.0)/(tot-1) END h FROM kr),
 gh AS (SELECT m.user_id,sum(m.other_replies)::int rep,round(avg(m.health),1) health
  FROM tbs_group_health_month m,win WHERE d.code='M3' AND m.user_id IS NOT NULL
   AND m.month>=date_trunc('month',win.t0) AND m.month<win.t1 GROUP BY 1),
 ghp AS (SELECT gh.*,p.grp FROM gh JOIN peer2 p ON p.user_id=gh.user_id),
 gr AS (SELECT ghp.user_id,rep,health,rank() OVER (PARTITION BY grp ORDER BY rep)-1 lo,count(*) OVER (PARTITION BY grp,rep) eq,count(*) OVER (PARTITION BY grp) tot FROM ghp),
 gdat AS (SELECT gr.user_id,rep,health,CASE WHEN tot<=1 THEN 3 ELSE 1+4*(lo+(eq-1)/2.0)/(tot-1) END rh,
   CASE WHEN health IS NOT NULL THEN round(1+4*health/100.0,2) END v FROM gr),
 dat AS (SELECT COALESCE(k.user_id,g.user_id) user_id,k.n,g.rep,g.health,g.v,
   round(CASE WHEN g.user_id IS NULL THEN k.h WHEN k.user_id IS NULL THEN g.rh ELSE (k.h+g.rh)/2 END,2) h
  FROM kdat k FULL JOIN gdat g ON g.user_id=k.user_id),
 ids AS (SELECT selfp.user_id FROM selfp UNION SELECT oth.user_id FROM oth)
 SELECT i.user_id,sp.h,sp.v,o.h,o.v,o.n,dt.h,dt.n,
  round((SELECT avg(z) FROM unnest(ARRAY[sp.h,o.h,dt.h]) z),2),round((SELECT avg(z) FROM unnest(ARRAY[sp.v,o.v,dt.v]) z),2),
  dt.v,dt.rep,dt.health
 FROM ids i LEFT JOIN selfp sp ON sp.user_id=i.user_id LEFT JOIN oth o ON o.user_id=i.user_id LEFT JOIN dat dt ON dt.user_id=i.user_id;
$$;

CREATE OR REPLACE FUNCTION tbs_matrix_snapshot(rid integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE d tbs_matrix_defs%ROWTYPE; n integer:=0; BEGIN
 FOR d IN SELECT md.* FROM tbs_matrix_defs md JOIN tbs_survey_rounds r ON r.code=md.survey_code WHERE r.id=rid AND r.closed_at IS NOT NULL LOOP
  IF NOT EXISTS(SELECT 1 FROM tbs_matrix_snapshots WHERE round_id=rid AND code=d.code) THEN
   INSERT INTO tbs_matrix_snapshots(round_id,code) VALUES(rid,d.code);
   INSERT INTO tbs_matrix_results(round_id,code,user_id,name,department,sh,sv,oh,ov,onum,dh,dn,bh,bv,dv,dr,dg)
    SELECT rid,d.code,l.user_id,tbs_attendance_name(l.user_id),e.department,l.sh,l.sv,l.oh,l.ov,l.onum,l.dh,l.dn,l.bh,l.bv,l.dv,l.dr,l.dg
    FROM tbs_matrix_live(d,rid) l JOIN tbs_employees e ON e.user_id=l.user_id WHERE l.bh IS NOT NULL AND l.bv IS NOT NULL;
   n:=n+1;
  END IF;
 END LOOP;
 RETURN n;
END $$;

CREATE OR REPLACE FUNCTION tbs_matrix_cycles(d tbs_matrix_defs) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH r AS (SELECT * FROM tbs_survey_rounds WHERE code=d.survey_code ORDER BY id DESC LIMIT 8),
 pts AS (
  SELECT s.round_id,s.user_id,s.name,s.department,s.sh,s.sv,s.oh,s.ov,s.onum,s.dh,s.dn,s.bh,s.bv,s.dv,s.dr,s.dg
   FROM tbs_matrix_results s JOIN r ON r.id=s.round_id WHERE s.code=d.code
  UNION ALL
  SELECT r.id,l.user_id,tbs_attendance_name(l.user_id),e.department,l.sh,l.sv,l.oh,l.ov,l.onum,l.dh,l.dn,l.bh,l.bv,l.dv,l.dr,l.dg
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
     'data',CASE WHEN f.dh IS NOT NULL OR f.dv IS NOT NULL THEN jsonb_build_object('h',f.dh,'v',f.dv,'thanks',f.dn,'replies',f.dr,'health',f.dg) END,
     'adjust',CASE WHEN f.adh IS NOT NULL OR f.adv IS NOT NULL THEN jsonb_build_object('h',f.adh,'v',f.adv,'reasonH',f.rh,'reasonV',f.rv,'byH',f.byh,'byV',f.byv) END)
     ORDER BY f.department NULLS LAST,f.name),'[]'::jsonb)
    FROM fin f WHERE f.round_id=r.id))
  ORDER BY r.id DESC),'[]'::jsonb) FROM r;
$$;

CREATE OR REPLACE FUNCTION tbs_group_health_overview() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,
  'settings',(SELECT jsonb_build_object('weights',weights,'reportDays',report_days,'updatedAt',updated_at,'updatedBy',updated_by) FROM tbs_group_health_settings WHERE singleton),
  'links',(SELECT COALESCE(jsonb_object_agg(l.name,l.user_id),'{}'::jsonb) FROM tbs_line_staff_links l),
  'employees',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',e.user_id,'name',tbs_attendance_name(e.user_id),'department',e.department) ORDER BY tbs_attendance_name(e.user_id)),'[]'::jsonb)
   FROM tbs_employees e WHERE COALESCE(e.status,'active')='active'),
  'months',(SELECT COALESCE(jsonb_agg(jsonb_build_object('month',mm.month,'savedAt',mm.saved_at,'savedBy',mm.saved_by,'asOf',mm.as_of,'rows',mm.rows) ORDER BY mm.month DESC),'[]'::jsonb) FROM (
   SELECT m.month,max(m.saved_at) saved_at,max(m.saved_by) saved_by,max(m.as_of) as_of,
    jsonb_agg(jsonb_build_object('name',m.name,'userId',m.user_id,'employee',CASE WHEN m.user_id IS NOT NULL THEN tbs_attendance_name(m.user_id) END,
     'groups',m.groups,'health',m.health,'within60',m.within60,'replies',m.replies,'waiting',m.waiting,'otherReplies',m.other_replies) ORDER BY m.name) rows
   FROM tbs_group_health_month m WHERE m.month>=date_trunc('month',now()-interval '6 months') GROUP BY m.month) mm));
$$;

CREATE OR REPLACE FUNCTION tbs_group_health_admin(op text,b jsonb,tag text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE w jsonb; k text; total numeric:=0; mon date; r jsonb; n integer; BEGIN
 IF op='health-settings-save' THEN
  w:=b->'weights';
  IF jsonb_typeof(w)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Set the weights.'); END IF;
  FOREACH k IN ARRAY ARRAY['reply','pending','contact','mood','report'] LOOP
   IF jsonb_typeof(w->k)<>'number' OR (w->>k)::numeric<0 OR (w->>k)::numeric>100 OR (w->>k)::numeric<>round((w->>k)::numeric) THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Each weight is a whole number from 0 to 100.');
   END IF;
   total:=total+(w->>k)::numeric;
  END LOOP;
  IF total<>100 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Weights must add up to 100.'); END IF;
  IF jsonb_typeof(b->'reportDays')<>'number' OR (b->>'reportDays')::numeric NOT BETWEEN 7 AND 180 OR (b->>'reportDays')::numeric<>round((b->>'reportDays')::numeric) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Report cycle is 7 to 180 days.');
  END IF;
  UPDATE tbs_group_health_settings SET weights=jsonb_build_object('reply',(w->>'reply')::int,'pending',(w->>'pending')::int,'contact',(w->>'contact')::int,'mood',(w->>'mood')::int,'report',(w->>'report')::int),
   report_days=(b->>'reportDays')::int,updated_at=now(),updated_by=tag WHERE singleton;
 ELSIF op='health-link-save' THEN
  IF COALESCE(length(btrim(b->>'name')),0) NOT BETWEEN 1 AND 120 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a name.'); END IF;
  IF NULLIF(b->>'userId','') IS NULL THEN
   DELETE FROM tbs_line_staff_links WHERE name=b->>'name';
   UPDATE tbs_group_health_month SET user_id=NULL WHERE name=b->>'name';
  ELSE
   IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=b->>'userId' AND COALESCE(status,'active')='active') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
   INSERT INTO tbs_line_staff_links(name,user_id,set_by) VALUES(b->>'name',b->>'userId',tag)
    ON CONFLICT(name) DO UPDATE SET user_id=EXCLUDED.user_id,set_by=EXCLUDED.set_by,set_at=now();
   UPDATE tbs_group_health_month SET user_id=b->>'userId' WHERE name=b->>'name';
  END IF;
 ELSIF op='health-month-save' THEN
  IF COALESCE(b->>'month','') !~ '^20\d{2}-(0[1-9]|1[0-2])$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a month.'); END IF;
  mon:=(b->>'month'||'-01')::date;
  IF mon>date_trunc('month',now())::date THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','That month has not started.'); END IF;
  IF jsonb_typeof(b->'rows')<>'array' OR jsonb_array_length(b->'rows') NOT BETWEEN 1 AND 300 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Nothing to save.'); END IF;
  IF COALESCE(b->>'asOf','') !~ '^20\d{2}-\d{2}-\d{2}$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing snapshot date.'); END IF;
  DELETE FROM tbs_group_health_month WHERE month=mon;
  FOR r IN SELECT * FROM jsonb_array_elements(b->'rows') LOOP
   IF COALESCE(length(btrim(r->>'name')),0) NOT BETWEEN 1 AND 120
    OR jsonb_typeof(r->'groups')<>'number' OR jsonb_typeof(r->'replies')<>'number' OR jsonb_typeof(r->'waiting')<>'number' OR jsonb_typeof(r->'otherReplies')<>'number'
    OR jsonb_typeof(r->'health') NOT IN ('number','null') OR jsonb_typeof(r->'within60') NOT IN ('number','null') THEN
    RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='bad row';
   END IF;
   INSERT INTO tbs_group_health_month(month,name,user_id,groups,health,within60,replies,waiting,other_replies,as_of,saved_by)
   VALUES(mon,btrim(r->>'name'),(SELECT l.user_id FROM tbs_line_staff_links l WHERE l.name=btrim(r->>'name')),
    (r->>'groups')::int,(r->>'health')::numeric,(r->>'within60')::numeric,(r->>'replies')::int,(r->>'waiting')::int,(r->>'otherReplies')::int,(b->>'asOf')::date,tag)
   ON CONFLICT(month,name) DO NOTHING;
  END LOOP;
 END IF;
 RETURN tbs_group_health_overview();
EXCEPTION WHEN invalid_parameter_value OR check_violation OR numeric_value_out_of_range OR invalid_text_representation THEN
 RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Some rows are not valid.');
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_crm_hr_before_health(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_health;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80); tag text; aid uuid; res jsonb; BEGIN
 IF op IS NULL OR op NOT LIKE 'health-%' THEN RETURN tbs_crm_hr_before_health(payload); END IF;
 IF op='health-weights' THEN
  RETURN (SELECT jsonb_build_object('ok',true,'weights',weights,'reportDays',report_days) FROM tbs_group_health_settings WHERE singleton);
 END IF;
 IF op NOT IN ('health-overview','health-settings-save','health-link-save','health-month-save') THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted'); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 IF COALESCE(payload->>'crmRole','')<>'hr' THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Only HR can see this.'); END IF;
 SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF aid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 IF op='health-overview' THEN RETURN tbs_group_health_overview(); END IF;
 tag:=left('CRM · '||who,120);
 res:=tbs_group_health_admin(op,b,tag);
 IF (res->>'ok')::boolean THEN
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target)
  VALUES(aid,'crm-'||op,left(concat_ws(' · ',NULLIF(b->>'month',''),NULLIF(b->>'name',''),NULLIF(b->>'userId',''),CASE WHEN op='health-month-save' THEN jsonb_array_length(b->'rows')::text||' rows' END,who),300));
 END IF;
 RETURN res;
END $$;
COMMIT;
