BEGIN;
CREATE TABLE IF NOT EXISTS tbs_office_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 work_minutes integer NOT NULL DEFAULT 480 CHECK(work_minutes BETWEEN 60 AND 720),
 break_minutes integer NOT NULL DEFAULT 60 CHECK(break_minutes BETWEEN 0 AND 180),
 break_after_minutes integer NOT NULL DEFAULT 300 CHECK(break_after_minutes BETWEEN 0 AND 720),
 photo_days integer NOT NULL DEFAULT 90 CHECK(photo_days BETWEEN 7 AND 730),
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);
INSERT INTO tbs_office_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_office_networks(
 id serial PRIMARY KEY,
 network cidr NOT NULL UNIQUE,
 label text,
 added_by text,
 added_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tbs_office_shifts(
 id serial PRIMARY KEY,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 work_date date NOT NULL,
 in_at timestamptz NOT NULL,
 out_at timestamptz,
 in_ip inet,
 out_ip inet,
 missed_out boolean NOT NULL DEFAULT false,
 CHECK(out_at IS NULL OR out_at>in_at)
);
CREATE INDEX IF NOT EXISTS tbs_office_shifts_user ON tbs_office_shifts(user_id,in_at DESC);
CREATE INDEX IF NOT EXISTS tbs_office_shifts_date ON tbs_office_shifts(work_date);
CREATE UNIQUE INDEX IF NOT EXISTS tbs_office_shifts_one_open ON tbs_office_shifts(user_id) WHERE out_at IS NULL AND NOT missed_out;

CREATE TABLE IF NOT EXISTS tbs_office_photos(
 shift_id integer NOT NULL REFERENCES tbs_office_shifts(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('in','out')),
 content bytea NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(shift_id,kind)
);

CREATE TABLE IF NOT EXISTS tbs_office_consents(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 accepted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tbs_office_refused(
 id bigserial PRIMARY KEY,
 user_id text,
 ip inet NOT NULL,
 at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tbs_office_refused_at ON tbs_office_refused(at);

CREATE OR REPLACE FUNCTION tbs_office_ip(v text) RETURNS inet LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
 IF v IS NULL OR btrim(v)='' OR length(v)>64 THEN RETURN NULL; END IF;
 RETURN host(btrim(v)::inet)::inet;
EXCEPTION WHEN others THEN RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION tbs_office_network_of(ip inet) RETURNS cidr LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN ip IS NULL THEN NULL WHEN family(ip)=4 THEN set_masklen(ip,32)::cidr ELSE set_masklen(ip,64)::cidr END;
$$;

CREATE OR REPLACE FUNCTION tbs_office_on_network(ip inet) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT ip IS NOT NULL AND EXISTS(SELECT 1 FROM tbs_office_networks n WHERE ip<<=n.network);
$$;

CREATE OR REPLACE FUNCTION tbs_office_open(uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM tbs_employees e WHERE e.user_id=uid AND COALESCE(e.status,'active')='active' AND e.employment_type='employee')
  AND (COALESCE((SELECT enabled FROM tbs_office_settings WHERE singleton),false) OR EXISTS(SELECT 1 FROM tbs_voice_testers t WHERE t.user_id=uid));
$$;

CREATE OR REPLACE FUNCTION tbs_office_worked(in_at timestamptz,out_at timestamptz) RETURNS integer LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN out_at IS NULL OR out_at<=in_at THEN 0 ELSE greatest(0,span-CASE WHEN span>s.break_after_minutes THEN s.break_minutes ELSE 0 END) END
 FROM (SELECT floor(extract(epoch FROM out_at-in_at)/60)::integer span) x,tbs_office_settings s WHERE s.singleton;
$$;

CREATE OR REPLACE FUNCTION tbs_office_shift_json(x tbs_office_shifts,admin boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('id',x.id,'date',x.work_date,'in',x.in_at,'out',x.out_at,'missedOut',x.missed_out,
  'workedMin',tbs_office_worked(x.in_at,x.out_at),
  'inPhoto',EXISTS(SELECT 1 FROM tbs_office_photos p WHERE p.shift_id=x.id AND p.kind='in'),
  'outPhoto',EXISTS(SELECT 1 FROM tbs_office_photos p WHERE p.shift_id=x.id AND p.kind='out'))
 ||CASE WHEN admin THEN jsonb_build_object('userId',x.user_id,'employee',tbs_attendance_name(x.user_id),'inIp',host(x.in_ip),'outIp',host(x.out_ip)) ELSE '{}'::jsonb END;
$$;

CREATE OR REPLACE FUNCTION tbs_office_tidy(uid text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 UPDATE tbs_office_shifts SET missed_out=true WHERE out_at IS NULL AND NOT missed_out AND in_at<now()-interval '16 hours' AND (uid IS NULL OR user_id=uid);
 DELETE FROM tbs_office_photos p USING tbs_office_shifts x WHERE x.id=p.shift_id AND x.in_at<now()-make_interval(days=>(SELECT photo_days FROM tbs_office_settings WHERE singleton));
 DELETE FROM tbs_office_refused WHERE at<now()-interval '30 days';
END $$;

CREATE OR REPLACE FUNCTION tbs_office_state(uid text,ip inet) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,'open',tbs_office_open(uid),
  'consented',EXISTS(SELECT 1 FROM tbs_office_consents c WHERE c.user_id=uid),
  'onNetwork',tbs_office_on_network(ip),
  'today',tbs_bkk_today(),
  'settings',jsonb_build_object('workMinutes',s.work_minutes,'photoDays',s.photo_days),
  'current',(SELECT tbs_office_shift_json(x,false) FROM tbs_office_shifts x WHERE x.user_id=uid AND x.out_at IS NULL AND NOT x.missed_out ORDER BY x.id DESC LIMIT 1),
  'shifts',(SELECT COALESCE(jsonb_agg(tbs_office_shift_json(x,false) ORDER BY x.in_at DESC),'[]'::jsonb) FROM tbs_office_shifts x WHERE x.user_id=uid AND x.work_date>=tbs_bkk_today()-14),
  'weekMin',(SELECT COALESCE(sum(tbs_office_worked(x.in_at,x.out_at)),0) FROM tbs_office_shifts x WHERE x.user_id=uid AND x.work_date>=date_trunc('week',tbs_bkk_today())::date))
 FROM tbs_office_settings s WHERE s.singleton;
$$;

CREATE OR REPLACE FUNCTION tbs_office_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text:=tbs_resolve_employee(payload->>'accountId'); ip inet:=tbs_office_ip(payload->>'ip'); pic text:=COALESCE(payload->>'photo',''); x tbs_office_shifts%ROWTYPE; act text; BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
 END IF;
 PERFORM tbs_office_tidy(uid);
 IF operation='office-state' THEN RETURN tbs_office_state(uid,ip); END IF;
 IF NOT tbs_office_open(uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Office clock-in is not open for your account.'); END IF;
 IF operation='office-consent' THEN
  INSERT INTO tbs_office_consents(user_id) VALUES(uid) ON CONFLICT DO NOTHING;
  RETURN tbs_office_state(uid,ip);
 END IF;
 IF operation NOT IN ('office-in','office-out') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown office operation.'); END IF;
 act:=substr(operation,8);
 IF NOT EXISTS(SELECT 1 FROM tbs_office_consents WHERE user_id=uid) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',428,'error','Read and accept the notice before you clock in.');
 END IF;
 IF NOT tbs_office_on_network(ip) THEN
  IF ip IS NOT NULL AND (SELECT count(*) FROM tbs_office_refused WHERE user_id=uid AND at>now()-interval '1 day')<20 THEN
   INSERT INTO tbs_office_refused(user_id,ip) VALUES(uid,ip);
  END IF;
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Connect to TBS WiFi to clock '||act||'.')||(tbs_office_state(uid,ip)-'ok');
 END IF;
 IF length(pic) NOT BETWEEN 1000 AND 2900000 OR left(pic,4)<>'/9j/' OR pic!~'^[A-Za-z0-9+/]+={0,2}$' THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Take a photo of yourself to clock '||act||'.');
 END IF;
 IF act='in' THEN
  IF EXISTS(SELECT 1 FROM tbs_office_shifts WHERE user_id=uid AND out_at IS NULL AND NOT missed_out) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',409,'error','You are already clocked in.')||(tbs_office_state(uid,ip)-'ok');
  END IF;
  INSERT INTO tbs_office_shifts(user_id,work_date,in_at,in_ip) VALUES(uid,tbs_bkk_today(),now(),ip) RETURNING * INTO x;
 ELSE
  SELECT * INTO x FROM tbs_office_shifts WHERE user_id=uid AND out_at IS NULL AND NOT missed_out ORDER BY id DESC LIMIT 1 FOR UPDATE;
  IF x.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','You are not clocked in.')||(tbs_office_state(uid,ip)-'ok'); END IF;
  IF now()<=x.in_at THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Please wait a moment before clocking out.'); END IF;
  UPDATE tbs_office_shifts SET out_at=now(),out_ip=ip WHERE id=x.id;
 END IF;
 INSERT INTO tbs_office_photos(shift_id,kind,content) VALUES(x.id,act,decode(pic,'base64'))
  ON CONFLICT(shift_id,kind) DO UPDATE SET content=EXCLUDED.content,created_at=now();
 RETURN tbs_office_state(uid,ip);
END $$;

CREATE OR REPLACE FUNCTION tbs_office_overview(b jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE s tbs_office_settings%ROWTYPE; d_from date; d_to date; BEGIN
 PERFORM tbs_office_tidy(NULL);
 SELECT * INTO s FROM tbs_office_settings WHERE singleton;
 d_from:=COALESCE(NULLIF(b->>'from','')::date,date_trunc('month',tbs_bkk_today())::date);
 d_to:=least(COALESCE(NULLIF(b->>'to','')::date,tbs_bkk_today()),d_from+92);
 RETURN jsonb_build_object('ok',true,'from',d_from,'to',d_to,'today',tbs_bkk_today(),
  'settings',jsonb_build_object('enabled',s.enabled,'workMinutes',s.work_minutes,'breakMinutes',s.break_minutes,'breakAfterMinutes',s.break_after_minutes,'photoDays',s.photo_days,'updatedAt',s.updated_at,'updatedBy',s.updated_by),
  'staff',(SELECT count(*) FROM tbs_employees e WHERE COALESCE(e.status,'active')='active' AND e.employment_type='employee'),
  'testers',(SELECT COALESCE(jsonb_agg(tbs_attendance_name(t.user_id) ORDER BY 1),'[]'::jsonb) FROM tbs_voice_testers t JOIN tbs_employees e ON e.user_id=t.user_id WHERE COALESCE(e.status,'active')='active' AND e.employment_type='employee'),
  'consented',(SELECT count(*) FROM tbs_office_consents),
  'plans',(SELECT jsonb_agg(jsonb_build_object('code',code,'name',name,'days',days) ORDER BY code) FROM tbs_office_plans),
  'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',e.user_id,'no',e.tbs_id,'name',tbs_attendance_name(e.user_id),'department',e.department,'plan',tbs_office_plan_of(e.user_id),'consented',EXISTS(SELECT 1 FROM tbs_office_consents c WHERE c.user_id=e.user_id)) ORDER BY e.tbs_id NULLS LAST,e.first_name),'[]'::jsonb)
   FROM tbs_employees e WHERE COALESCE(e.status,'active')='active' AND e.employment_type='employee'),
  'networks',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',n.id,'network',n.network::text,'label',n.label,'addedBy',n.added_by,'addedAt',n.added_at) ORDER BY n.id),'[]'::jsonb) FROM tbs_office_networks n),
  'refused',(SELECT COALESCE(jsonb_agg(jsonb_build_object('network',g.net::text,'tries',g.tries,'last',g.last,'people',g.people) ORDER BY g.last DESC),'[]'::jsonb) FROM (
    SELECT f.net,count(*) tries,max(f.at) last,COALESCE(jsonb_agg(DISTINCT tbs_attendance_name(f.user_id)) FILTER (WHERE f.user_id IS NOT NULL),'[]'::jsonb) people
    FROM (SELECT tbs_office_network_of(ip) net,user_id,at FROM tbs_office_refused WHERE at>now()-interval '7 days' AND NOT tbs_office_on_network(ip)) f
    GROUP BY f.net ORDER BY max(f.at) DESC LIMIT 20) g),
  'shifts',(SELECT COALESCE(jsonb_agg(tbs_office_shift_json(x,true) ORDER BY x.in_at DESC),'[]'::jsonb) FROM tbs_office_shifts x WHERE x.work_date BETWEEN d_from AND d_to));
END $$;


CREATE TABLE IF NOT EXISTS tbs_office_plans(
 code text PRIMARY KEY CHECK(code ~ '^[a-z][a-z0-9-]{0,30}$'),
 name text NOT NULL,
 days jsonb NOT NULL
);
INSERT INTO tbs_office_plans(code,name,days) VALUES
 ('standard','Standard','{"1":["09:00","16:30"],"2":["08:30","16:30"],"3":["08:30","16:30"],"4":["08:30","16:30"],"5":["08:30","15:30"]}'),
 ('mgr','MGR','{"1":["08:00","17:00"],"2":["08:00","17:00"],"3":["08:00","17:00"],"4":["08:00","17:00"],"5":["08:00","17:00"]}'),
 ('bill','Bill','{"1":["10:00","17:30"],"2":["10:00","17:30"],"3":["10:00","17:30"],"4":["10:00","17:30"],"5":["10:00","17:30"]}')
ON CONFLICT(code) DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_office_people(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 plan text NOT NULL REFERENCES tbs_office_plans(code),
 updated_by text,
 updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION tbs_office_plan_of(uid text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT plan FROM tbs_office_people WHERE user_id=uid),'standard');
$$;

CREATE OR REPLACE FUNCTION tbs_office_bkk(t timestamptz) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT to_char(t AT TIME ZONE 'Asia/Bangkok','HH24:MI');
$$;

CREATE OR REPLACE FUNCTION tbs_office_at(d date,hm text) RETURNS timestamptz LANGUAGE sql STABLE AS $$
 SELECT (d+hm::time) AT TIME ZONE 'Asia/Bangkok';
$$;

CREATE OR REPLACE FUNCTION tbs_office_leave_on(uid text,d date) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('type',r.leave_type,'days',CASE WHEN r.leave_days<1 THEN r.leave_days ELSE 1 END,'half',r.half_day_period)
 FROM leave_requests r
 WHERE r.user_id=uid AND r.status='Approved' AND d BETWEEN r.start_date AND r.end_date
  AND (NULLIF(btrim(COALESCE(r.selected_dates,'')),'') IS NULL OR d::text=ANY(string_to_array(replace(r.selected_dates,' ',''),',')))
 ORDER BY r.id LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION tbs_office_report(b jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE m date; BEGIN
 IF COALESCE(b->>'month','')!~'^\d{4}-(0[1-9]|1[0-2])$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a month.'); END IF;
 m:=(b->>'month'||'-01')::date;
 PERFORM tbs_office_tidy(NULL);
 RETURN jsonb_build_object('ok',true,'month',b->>'month','from',m,'to',(m+interval '1 month')::date-1,'createdAt',now(),
  'plans',(SELECT jsonb_agg(jsonb_build_object('code',code,'name',name,'days',days) ORDER BY code) FROM tbs_office_plans),
  'people',(SELECT COALESCE(jsonb_agg(p ORDER BY (p->>'no')::integer NULLS LAST,p->>'name'),'[]'::jsonb) FROM (
   SELECT jsonb_build_object('no',e.tbs_id,'name',COALESCE(NULLIF(e.nickname,''),e.first_name),'fullName',tbs_attendance_name(e.user_id),'department',e.department,'plan',tbs_office_plan_of(e.user_id),
    'days',(SELECT jsonb_agg(jsonb_build_object('date',d::date,'dow',extract(isodow FROM d)::integer,
      'holiday',(SELECT COALESCE(NULLIF(w.note,''),'Holiday') FROM tbs_work_calendar w WHERE w.day=d::date AND NOT w.working),
      'start',pl.days->extract(isodow FROM d)::text->>0,'end',pl.days->extract(isodow FROM d)::text->>1,
      'leave',tbs_office_leave_on(e.user_id,d::date),
      'punches',(SELECT COALESCE(jsonb_agg(jsonb_build_object('in',tbs_office_bkk(x.in_at),'out',CASE WHEN x.out_at IS NOT NULL THEN tbs_office_bkk(x.out_at) END,'inAt',x.in_at,'outAt',x.out_at,'missedOut',x.missed_out) ORDER BY x.in_at),'[]'::jsonb)
        FROM tbs_office_shifts x WHERE x.user_id=e.user_id AND x.work_date=d::date)) ORDER BY d)
     FROM generate_series(m,(m+interval '1 month')::date-1,interval '1 day') d)) p
   FROM tbs_employees e JOIN tbs_office_plans pl ON pl.code=tbs_office_plan_of(e.user_id)
   WHERE COALESCE(e.status,'active')='active' AND e.employment_type='employee') q));
END $$;

CREATE OR REPLACE FUNCTION tbs_office_admin(op text,b jsonb,tag text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE ip inet; net cidr; BEGIN
 IF op='office-overview' THEN RETURN tbs_office_overview(b); END IF;
 IF op='office-report' THEN RETURN tbs_office_report(b); END IF;
 IF op='office-photo' THEN
  IF COALESCE(b->>'shiftId','')!~'^[1-9][0-9]{0,8}$' OR COALESCE(b->>'kind','') NOT IN ('in','out') THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Invalid photo'); END IF;
  RETURN COALESCE((SELECT jsonb_build_object('ok',true,'mime','image/jpeg','content',translate(encode(content,'base64'),E'\n','')) FROM tbs_office_photos WHERE shift_id=(b->>'shiftId')::integer AND kind=b->>'kind'),
   jsonb_build_object('ok',false,'statusCode',404,'error','Photo not found.'));
 END IF;
 IF op='office-settings-save' THEN
  IF jsonb_typeof(b->'enabled')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  UPDATE tbs_office_settings SET enabled=(b->>'enabled')::boolean,updated_at=now(),updated_by=tag WHERE singleton;
 ELSIF op='office-network-add' THEN
  IF strpos(COALESCE(b->>'network',''),'/')>0 THEN
   BEGIN
    net:=btrim(b->>'network')::cidr;
   EXCEPTION WHEN others THEN net:=NULL;
   END;
  ELSE
   net:=tbs_office_network_of(tbs_office_ip(b->>'network'));
  END IF;
  IF net IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Enter a network address.'); END IF;
  IF (family(net)=4 AND masklen(net)<24) OR (family(net)=6 AND masklen(net)<48) THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','That network is too wide.'); END IF;
  INSERT INTO tbs_office_networks(network,label,added_by) VALUES(net,NULLIF(left(btrim(COALESCE(b->>'label','')),60),''),tag) ON CONFLICT(network) DO UPDATE SET label=COALESCE(EXCLUDED.label,tbs_office_networks.label);
 ELSIF op='office-person-plan' THEN
  IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=b->>'userId' AND employment_type='employee') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  IF NOT EXISTS(SELECT 1 FROM tbs_office_plans WHERE code=b->>'plan') THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a shift.'); END IF;
  INSERT INTO tbs_office_people(user_id,plan,updated_by) VALUES(b->>'userId',b->>'plan',tag)
   ON CONFLICT(user_id) DO UPDATE SET plan=EXCLUDED.plan,updated_by=EXCLUDED.updated_by,updated_at=now();
 ELSIF op='office-network-remove' THEN
  DELETE FROM tbs_office_networks WHERE id=NULLIF(b->>'id','')::integer;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Network not found.'); END IF;
 ELSE
  RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown office operation.');
 END IF;
 RETURN tbs_office_overview(b);
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_cancellation_before_office(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_cancellation(text,jsonb) RENAME TO tbs_cancellation_before_office;
 END IF;
 IF to_regprocedure('tbs_crm_hr_before_office(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_office;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_cancellation(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF operation LIKE 'office-%' THEN RETURN tbs_office_employee(operation,payload); END IF;
 RETURN tbs_cancellation_before_office(operation,payload);
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; r jsonb; tag text; BEGIN
 IF op IS NULL OR op NOT IN ('office-overview','office-report','office-photo','office-settings-save','office-network-add','office-network-remove','office-person-plan') THEN RETURN tbs_crm_hr_before_office(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 r:=tbs_office_admin(op,b,tag);
 IF op NOT IN ('office-overview','office-report','office-photo') AND COALESCE((r->>'ok')::boolean,false) THEN
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op,left(concat_ws(' · ',NULLIF(b->>'network',''),NULLIF(b->>'id',''),NULLIF(b->>'enabled',''),NULLIF(b->>'userId',''),NULLIF(b->>'plan',''),who),300));
 END IF;
 RETURN r;
END $$;
COMMIT;
