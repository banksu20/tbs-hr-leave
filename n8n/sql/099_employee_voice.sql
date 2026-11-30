BEGIN;
CREATE TABLE IF NOT EXISTS tbs_voice_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);
INSERT INTO tbs_voice_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS tbs_voice_testers(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 added_by text,
 added_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tbs_voice_items(
 id serial PRIMARY KEY,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 body text NOT NULL CHECK(length(body) BETWEEN 3 AND 2000),
 topic text CHECK(topic IS NULL OR length(topic) BETWEEN 1 AND 80),
 severity smallint CHECK(severity BETWEEN 1 AND 3),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','received','in_progress','done','not_doing')),
 reply text CHECK(reply IS NULL OR length(reply)<=1000),
 replied_by text,
 replied_at timestamptz,
 reply_seen_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tbs_voice_items_user ON tbs_voice_items(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS tbs_surveys(
 code text PRIMARY KEY,
 sort smallint NOT NULL,
 about text NOT NULL CHECK(about IN ('self','lead')),
 title_en text NOT NULL, title_th text NOT NULL,
 x_en text NOT NULL, x_th text NOT NULL,
 y_en text NOT NULL, y_th text NOT NULL
);
CREATE TABLE IF NOT EXISTS tbs_survey_questions(
 code text NOT NULL REFERENCES tbs_surveys(code) ON DELETE CASCADE,
 axis text NOT NULL CHECK(axis IN ('x','y')),
 n smallint NOT NULL CHECK(n BETWEEN 1 AND 3),
 text_en text NOT NULL, text_th text NOT NULL,
 PRIMARY KEY(code,axis,n)
);
CREATE TABLE IF NOT EXISTS tbs_survey_rounds(
 id serial PRIMARY KEY,
 code text NOT NULL REFERENCES tbs_surveys(code),
 opened_at timestamptz NOT NULL DEFAULT now(),
 opened_by text,
 closed_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS tbs_survey_rounds_one_open ON tbs_survey_rounds(code) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS tbs_survey_responses(
 round_id integer NOT NULL REFERENCES tbs_survey_rounds(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 about_user_id text REFERENCES tbs_employees(user_id) ON DELETE SET NULL,
 answers jsonb NOT NULL,
 x numeric(3,2) NOT NULL CHECK(x BETWEEN 1 AND 5),
 y numeric(3,2) NOT NULL CHECK(y BETWEEN 1 AND 5),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(round_id,user_id)
);

INSERT INTO tbs_surveys(code,sort,about,title_en,title_th,x_en,x_th,y_en,y_th) VALUES
 ('O1',1,'self','How TBS works','TBS ทำงานแบบไหน','Structure','ความเป็นระบบ','Decentralisation','การกระจายอำนาจ'),
 ('G2',2,'lead','My team lead','หัวหน้าของฉัน','Trust','ความไว้ใจ','Coaching','การโค้ช'),
 ('M1',3,'self','AI readiness','ความพร้อมใช้ AI','Will to learn','ความอยากเรียนรู้','AI skill','ทักษะใช้ AI'),
 ('M3',4,'self','Results and helping','ผลงานและการช่วยเหลือกัน','Helping others','การช่วยเหลือกัน','Results','ผลงาน')
ON CONFLICT(code) DO NOTHING;
INSERT INTO tbs_survey_questions(code,axis,n,text_en,text_th) VALUES
 ('O1','x',1,'Our team has clear steps for the main work.','ทีมมีขั้นตอนการทำงานหลักที่ชัดเจน'),
 ('O1','x',2,'I know who is responsible for each task.','ฉันรู้ว่างานแต่ละอย่างใครเป็นคนรับผิดชอบ'),
 ('O1','x',3,'Work still runs smoothly when someone is away.','งานยังเดินต่อได้ แม้มีคนไม่อยู่'),
 ('O1','y',1,'I can make decisions in my work without waiting for my lead.','ฉันตัดสินใจเรื่องงานของตัวเองได้ โดยไม่ต้องรอหัวหน้า'),
 ('O1','y',2,'My lead sets the goal and lets the team choose how.','หัวหน้าบอกเป้าหมาย แล้วให้ทีมเลือกวิธีทำเอง'),
 ('O1','y',3,'I can suggest and try new ways of working.','ฉันเสนอและลองวิธีทำงานใหม่ๆ ได้'),
 ('G2','x',1,'I can tell my lead about problems without worry.','ฉันบอกปัญหากับหัวหน้าได้โดยไม่ต้องกังวล'),
 ('G2','x',2,'My lead keeps their word.','หัวหน้าทำตามที่พูดไว้'),
 ('G2','x',3,'My lead stands up for the team.','หัวหน้าปกป้องและสนับสนุนทีม'),
 ('G2','y',1,'My lead gives me useful feedback on my work.','หัวหน้าให้คำแนะนำเรื่องงานที่เอาไปใช้ได้จริง'),
 ('G2','y',2,'My lead helps me learn new skills.','หัวหน้าช่วยให้ฉันได้เรียนรู้ทักษะใหม่'),
 ('G2','y',3,'My lead talks with me about my goals.','หัวหน้าคุยกับฉันเรื่องเป้าหมายของฉัน'),
 ('M1','x',1,'I want to learn new AI tools.','ฉันอยากเรียนรู้เครื่องมือ AI ใหม่ๆ'),
 ('M1','x',2,'I make time to practise new skills.','ฉันแบ่งเวลาฝึกทักษะใหม่'),
 ('M1','x',3,'I would join an AI course or workshop if offered.','ถ้ามีคอร์สหรือเวิร์กช็อป AI ฉันอยากเข้าร่วม'),
 ('M1','y',1,'I use AI tools in my work every week.','ฉันใช้เครื่องมือ AI ในงานทุกสัปดาห์'),
 ('M1','y',2,'I can write prompts that get the result I need.','ฉันเขียนคำสั่งให้ AI ได้ผลลัพธ์ตามที่ต้องการ'),
 ('M1','y',3,'I check AI output before I use it.','ฉันตรวจผลจาก AI ก่อนนำไปใช้เสมอ'),
 ('M3','x',1,'I help teammates when they are stuck.','ฉันช่วยเพื่อนร่วมทีมเมื่อเขาติดปัญหา'),
 ('M3','x',2,'I share what I know with the team.','ฉันแบ่งปันความรู้ให้ทีม'),
 ('M3','x',3,'I cover for others when they are away.','ฉันช่วยดูแลงานแทนเมื่อเพื่อนไม่อยู่'),
 ('M3','y',1,'I finish my work on time.','ฉันส่งงานตรงเวลา'),
 ('M3','y',2,'Clients are happy with my work.','ลูกค้าพอใจกับงานของฉัน'),
 ('M3','y',3,'I reach the goals set for me.','ฉันทำได้ตามเป้าหมายที่ตั้งไว้')
ON CONFLICT(code,axis,n) DO NOTHING;

CREATE OR REPLACE FUNCTION tbs_voice_access(uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT enabled FROM tbs_voice_settings WHERE singleton),false) OR EXISTS(SELECT 1 FROM tbs_voice_testers WHERE user_id=uid);
$$;
CREATE OR REPLACE FUNCTION tbs_voice_lead(uid text) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT e.manager_user_id FROM tbs_employees e JOIN tbs_employees m ON m.user_id=e.manager_user_id AND COALESCE(m.status,'active')='active'
 WHERE e.user_id=uid AND e.manager_user_id<>uid;
$$;
CREATE OR REPLACE FUNCTION tbs_voice_item_json(i tbs_voice_items) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('id',i.id,'body',i.body,'status',i.status,'reply',i.reply,'repliedAt',i.replied_at,'seen',i.reply_seen_at IS NOT NULL,'createdAt',i.created_at);
$$;
CREATE OR REPLACE FUNCTION tbs_survey_json(s tbs_surveys) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('code',s.code,'about',s.about,'titleEn',s.title_en,'titleTh',s.title_th,'xEn',s.x_en,'xTh',s.x_th,'yEn',s.y_en,'yTh',s.y_th,
  'questions',(SELECT COALESCE(jsonb_agg(jsonb_build_object('axis',q.axis,'n',q.n,'en',q.text_en,'th',q.text_th) ORDER BY q.axis,q.n),'[]'::jsonb) FROM tbs_survey_questions q WHERE q.code=s.code));
$$;

CREATE OR REPLACE FUNCTION tbs_voice_state(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,'access',true,
  'feedback',(SELECT COALESCE(jsonb_agg(tbs_voice_item_json(i) ORDER BY i.created_at DESC),'[]'::jsonb) FROM (SELECT * FROM tbs_voice_items WHERE user_id=uid ORDER BY created_at DESC LIMIT 30) i),
  'surveys',(SELECT COALESCE(jsonb_agg(tbs_survey_json(s)||jsonb_build_object('roundId',r.id,'openedAt',r.opened_at,
     'lead',CASE WHEN s.about='lead' THEN tbs_attendance_name(tbs_voice_lead(uid)) END,
     'mine',(SELECT jsonb_build_object('x',x.x,'y',x.y,'at',x.created_at) FROM tbs_survey_responses x WHERE x.round_id=r.id AND x.user_id=uid))
    ORDER BY s.sort),'[]'::jsonb)
   FROM tbs_survey_rounds r JOIN tbs_surveys s ON s.code=r.code
   WHERE r.closed_at IS NULL AND (s.about='self' OR tbs_voice_lead(uid) IS NOT NULL)),
  'team',(SELECT jsonb_build_object('roundId',r.id,'count',count(*),'x',round(avg(x.x),2),'y',round(avg(x.y),2))
   FROM tbs_survey_responses x JOIN tbs_survey_rounds r ON r.id=x.round_id
   WHERE r.code='G2' AND x.about_user_id=uid AND r.id=(SELECT max(r2.round_id) FROM tbs_survey_responses r2 WHERE r2.about_user_id=uid)
   GROUP BY r.id HAVING count(*)>=3));
$$;

CREATE OR REPLACE FUNCTION tbs_voice_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text:=tbs_resolve_employee(payload->>'accountId'); s tbs_surveys%ROWTYPE; r tbs_survey_rounds%ROWTYPE; body text; xs numeric[]; ys numeric[]; BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
 END IF;
 IF NOT tbs_voice_access(uid) THEN
  IF operation='voice-state' THEN RETURN jsonb_build_object('ok',true,'access',false); END IF;
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Feedback is not open for your account yet.');
 END IF;
 IF operation='voice-state' THEN RETURN tbs_voice_state(uid); END IF;
 IF operation='voice-send' THEN
  body:=btrim(COALESCE(payload->>'body',''));
  IF length(body)<3 OR length(body)>2000 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Write a little more and try again.'); END IF;
  IF (SELECT count(*) FROM tbs_voice_items WHERE user_id=uid AND created_at>now()-interval '1 day')>=10 THEN
   RETURN jsonb_build_object('ok',false,'statusCode',429,'error','You have sent a lot today. Try again tomorrow.');
  END IF;
  INSERT INTO tbs_voice_items(user_id,body) VALUES(uid,body);
  RETURN tbs_voice_state(uid);
 END IF;
 IF operation='voice-seen' THEN
  UPDATE tbs_voice_items SET reply_seen_at=now() WHERE user_id=uid AND reply IS NOT NULL AND reply_seen_at IS NULL;
  RETURN tbs_voice_state(uid);
 END IF;
 IF operation='voice-answer' THEN
  SELECT * INTO r FROM tbs_survey_rounds WHERE id=NULLIF(payload->>'roundId','')::integer AND closed_at IS NULL;
  IF r.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','This survey has closed.'); END IF;
  SELECT * INTO s FROM tbs_surveys WHERE code=r.code;
  IF s.about='lead' AND tbs_voice_lead(uid) IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','You have no team lead set yet.'); END IF;
  IF jsonb_typeof(payload->'x')<>'array' OR jsonb_typeof(payload->'y')<>'array' OR jsonb_array_length(payload->'x')<>3 OR jsonb_array_length(payload->'y')<>3
   OR EXISTS(SELECT 1 FROM jsonb_array_elements((payload->'x')||(payload->'y')) e WHERE jsonb_typeof(e)<>'number' OR e::text NOT IN ('1','2','3','4','5')) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Answer every question from 1 to 5.');
  END IF;
  SELECT array_agg(e::text::numeric) INTO xs FROM jsonb_array_elements(payload->'x') e;
  SELECT array_agg(e::text::numeric) INTO ys FROM jsonb_array_elements(payload->'y') e;
  INSERT INTO tbs_survey_responses(round_id,user_id,about_user_id,answers,x,y)
   VALUES(r.id,uid,CASE WHEN s.about='lead' THEN tbs_voice_lead(uid) END,jsonb_build_object('x',payload->'x','y',payload->'y'),
    round((xs[1]+xs[2]+xs[3])/3,2),round((ys[1]+ys[2]+ys[3])/3,2))
   ON CONFLICT(round_id,user_id) DO UPDATE SET about_user_id=EXCLUDED.about_user_id,answers=EXCLUDED.answers,x=EXCLUDED.x,y=EXCLUDED.y,created_at=now();
  RETURN tbs_voice_state(uid);
 END IF;
 RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown feedback operation.');
END $$;

CREATE OR REPLACE FUNCTION tbs_voice_overview(actor tbs_dashboard_accounts) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH vs AS (SELECT * FROM tbs_voice_settings WHERE singleton),
 people AS (SELECT e.user_id,tbs_attendance_name(e.user_id) AS name,e.department FROM tbs_employees e WHERE COALESCE(e.status,'active')='active'),
 reach AS (SELECT p.user_id FROM people p WHERE (SELECT enabled FROM vs) OR EXISTS(SELECT 1 FROM tbs_voice_testers t WHERE t.user_id=p.user_id))
 SELECT jsonb_build_object('ok',true,'scores',actor.role IN ('hr','ceo'),
  'settings',(SELECT jsonb_build_object('enabled',enabled,'updatedAt',updated_at,'updatedBy',updated_by) FROM vs),
  'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.name,'department',p.department,'tester',EXISTS(SELECT 1 FROM tbs_voice_testers t WHERE t.user_id=p.user_id)) ORDER BY p.department,p.name),'[]'::jsonb) FROM people p),
  'feedback',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',i.id,'userId',i.user_id,'name',tbs_attendance_name(i.user_id),'department',e.department,'body',i.body,'topic',i.topic,'severity',i.severity,
     'status',i.status,'reply',i.reply,'repliedBy',i.replied_by,'repliedAt',i.replied_at,'seen',i.reply_seen_at IS NOT NULL,'createdAt',i.created_at) ORDER BY i.created_at DESC),'[]'::jsonb)
   FROM tbs_voice_items i JOIN tbs_employees e ON e.user_id=i.user_id
   WHERE i.status NOT IN ('done','not_doing') OR i.replied_at>now()-interval '90 days' OR i.created_at>now()-interval '90 days'),
  'surveys',(SELECT COALESCE(jsonb_agg(tbs_survey_json(s)||jsonb_build_object(
     'invited',(SELECT count(*) FROM reach WHERE s.about='self' OR tbs_voice_lead(reach.user_id) IS NOT NULL),
     'round',(SELECT jsonb_build_object('id',r.id,'openedAt',r.opened_at,'openedBy',r.opened_by,'closedAt',r.closed_at,'answered',(SELECT count(*) FROM tbs_survey_responses x WHERE x.round_id=r.id)) FROM tbs_survey_rounds r WHERE r.code=s.code ORDER BY r.id DESC LIMIT 1),
     'rounds',(SELECT count(*) FROM tbs_survey_rounds r WHERE r.code=s.code),
     'responses',CASE WHEN actor.role IN ('hr','ceo') THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('userId',x.user_id,'name',tbs_attendance_name(x.user_id),'department',e.department,
        'aboutId',x.about_user_id,'about',tbs_attendance_name(x.about_user_id),'x',x.x,'y',x.y,'at',x.created_at,
        'prev',CASE WHEN s.about='self' THEN (SELECT jsonb_build_object('x',p.x,'y',p.y) FROM tbs_survey_responses p JOIN tbs_survey_rounds pr ON pr.id=p.round_id
          WHERE pr.code=s.code AND pr.id<x.round_id AND p.user_id=x.user_id ORDER BY pr.id DESC LIMIT 1) END) ORDER BY e.department,tbs_attendance_name(x.user_id)),'[]'::jsonb)
       FROM tbs_survey_responses x JOIN tbs_employees e ON e.user_id=x.user_id WHERE x.round_id=(SELECT max(id) FROM tbs_survey_rounds r WHERE r.code=s.code)) ELSE '[]'::jsonb END,
     'average',(SELECT jsonb_build_object('x',round(avg(x.x),2),'y',round(avg(x.y),2)) FROM tbs_survey_responses x WHERE x.round_id=(SELECT max(id) FROM tbs_survey_rounds r WHERE r.code=s.code) HAVING count(*)>0)
    ) ORDER BY s.sort),'[]'::jsonb) FROM tbs_surveys s));
$$;

CREATE OR REPLACE FUNCTION tbs_voice_admin(op text,b jsonb,actor tbs_dashboard_accounts) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE ids integer[]; n integer; st text; rep text; tp text; BEGIN
 IF actor.role NOT IN ('admin','ceo','hr') THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted'); END IF;
 IF op IN ('voice-reply','voice-topic') THEN
  IF jsonb_typeof(b->'ids')<>'array' OR jsonb_array_length(b->'ids') NOT BETWEEN 1 AND 200 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose feedback first.'); END IF;
  SELECT array_agg(DISTINCT (e#>>'{}')::integer) INTO ids FROM jsonb_array_elements(b->'ids') e WHERE (e#>>'{}') ~ '^[1-9]\d{0,8}$';
  IF ids IS NULL OR (SELECT count(*) FROM tbs_voice_items WHERE id=ANY(ids))<>cardinality(ids) THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Feedback not found.'); END IF;
 END IF;
 IF op='voice-settings-save' THEN
  IF jsonb_typeof(b->'enabled')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  UPDATE tbs_voice_settings SET enabled=(b->>'enabled')::boolean,updated_at=now(),updated_by=actor.username WHERE singleton;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-'||CASE WHEN (b->>'enabled')::boolean THEN 'on' ELSE 'off' END,NULL);
 ELSIF op='voice-tester-save' THEN
  IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=b->>'userId') OR jsonb_typeof(b->'tester')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  IF (b->>'tester')::boolean THEN INSERT INTO tbs_voice_testers(user_id,added_by) VALUES(b->>'userId',actor.username) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM tbs_voice_testers WHERE user_id=b->>'userId'; END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-tester-'||CASE WHEN (b->>'tester')::boolean THEN 'add' ELSE 'remove' END,b->>'userId');
 ELSIF op='voice-topic' THEN
  tp:=NULLIF(btrim(COALESCE(b->>'topic','')),'');
  IF length(tp)>80 OR (b ? 'severity' AND jsonb_typeof(b->'severity')<>'null' AND COALESCE(b->>'severity','') NOT IN ('1','2','3')) THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the topic and how serious it is.'); END IF;
  UPDATE tbs_voice_items SET topic=CASE WHEN b ? 'topic' THEN tp ELSE topic END,
   severity=CASE WHEN b ? 'severity' THEN NULLIF(b->>'severity','')::smallint ELSE severity END,
   status=CASE WHEN status='new' THEN 'received' ELSE status END WHERE id=ANY(ids);
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-topic',array_to_string(ids,','));
 ELSIF op='voice-reply' THEN
  st:=b->>'status';rep:=NULLIF(btrim(COALESCE(b->>'reply','')),'');
  IF st NOT IN ('received','in_progress','done','not_doing') OR length(rep)>1000 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a status.'); END IF;
  IF st='not_doing' AND rep IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Say why it will not be done.'); END IF;
  UPDATE tbs_voice_items SET status=st,
   reply=COALESCE(rep,reply),replied_by=CASE WHEN rep IS NOT NULL THEN actor.username ELSE replied_by END,
   replied_at=CASE WHEN rep IS NOT NULL OR st IS DISTINCT FROM status THEN now() ELSE replied_at END,
   reply_seen_at=CASE WHEN rep IS NOT NULL OR st IS DISTINCT FROM status THEN NULL ELSE reply_seen_at END
  WHERE id=ANY(ids);
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-reply-'||st,array_to_string(ids,','));
 ELSIF op='voice-round-open' THEN
  IF NOT EXISTS(SELECT 1 FROM tbs_surveys WHERE code=b->>'code') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Survey not found.'); END IF;
  IF EXISTS(SELECT 1 FROM tbs_survey_rounds WHERE code=b->>'code' AND closed_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','This survey is already open.'); END IF;
  INSERT INTO tbs_survey_rounds(code,opened_by) VALUES(b->>'code',actor.username);
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-round-open',b->>'code');
 ELSIF op='voice-round-close' THEN
  UPDATE tbs_survey_rounds SET closed_at=now() WHERE code=b->>'code' AND closed_at IS NULL;
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n=0 THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','This survey is not open.'); END IF;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-round-close',b->>'code');
 ELSIF op<>'voice-overview' THEN
  RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown feedback operation.');
 END IF;
 RETURN tbs_voice_overview(actor);
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_cancellation_before_voice(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_cancellation(text,jsonb) RENAME TO tbs_cancellation_before_voice;
 END IF;
 IF to_regprocedure('tbs_dashboard_auth_before_voice(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_dashboard_auth(jsonb) RENAME TO tbs_dashboard_auth_before_voice;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_cancellation(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF operation LIKE 'voice-%' THEN RETURN tbs_voice_employee(operation,payload); END IF;
 RETURN tbs_cancellation_before_voice(operation,payload);
END $$;
CREATE OR REPLACE FUNCTION tbs_dashboard_auth(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE actor tbs_dashboard_accounts%ROWTYPE; op text:=payload->>'operation'; BEGIN
 IF op NOT LIKE 'voice-%' THEN RETURN tbs_dashboard_auth_before_voice(payload); END IF;
 SELECT * INTO actor FROM tbs_dashboard_actor(payload->>'sessionHash');
 IF actor.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',401,'error','Sign in required'); END IF;
 RETURN tbs_voice_admin(op,COALESCE(payload->'body','{}'::jsonb),actor);
END $$;
COMMIT;
