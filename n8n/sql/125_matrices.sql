BEGIN;
CREATE TABLE IF NOT EXISTS tbs_matrix_defs(
 code text PRIMARY KEY CHECK(code ~ '^[A-Z][0-9]{1,2}$'),
 sort smallint NOT NULL,
 title_en text NOT NULL, title_th text NOT NULL,
 h_en text NOT NULL, h_th text NOT NULL,
 v_en text NOT NULL, v_th text NOT NULL,
 boxes jsonb NOT NULL,
 source_en text NOT NULL, source_th text NOT NULL,
 frequency text NOT NULL CHECK(frequency IN ('monthly','quarterly','half','yearly')),
 survey_code text REFERENCES tbs_surveys(code),
 swap boolean NOT NULL DEFAULT false,
 active boolean NOT NULL DEFAULT false,
 org_target jsonb,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);
CREATE TABLE IF NOT EXISTS tbs_matrix_goals(
 code text NOT NULL REFERENCES tbs_matrix_defs(code) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 h numeric(3,2) NOT NULL CHECK(h BETWEEN 1 AND 5),
 v numeric(3,2) NOT NULL CHECK(v BETWEEN 1 AND 5),
 note text CHECK(note IS NULL OR length(note)<=500),
 set_by text,
 set_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(code,user_id)
);
CREATE TABLE IF NOT EXISTS tbs_matrix_adjust(
 round_id integer NOT NULL REFERENCES tbs_survey_rounds(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 axis text NOT NULL CHECK(axis IN ('h','v')),
 delta smallint NOT NULL CHECK(delta IN (-1,1)),
 reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 300),
 set_by text,
 set_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(round_id,user_id,axis)
);

INSERT INTO tbs_matrix_defs(code,sort,title_en,title_th,h_en,h_th,v_en,v_th,boxes,source_en,source_th,frequency,survey_code,swap,active,org_target) VALUES
 ('O1',1,'Coordination','การประสานงาน','Decentralisation','การกระจายอำนาจ','Formalisation','ความเป็นระบบ',
  '{"A":{"en":"Family","th":"ครอบครัว"},"B":{"en":"Machine","th":"เครื่องจักร"},"C":{"en":"Market","th":"ตลาด"},"D":{"en":"Clan","th":"ชนเผ่า"}}',
  'Questionnaire, everyone','แบบสอบถาม ทุกคน','half','O1',true,true,'{"h":4,"v":2}'),
 ('O2',2,'Climate','บรรยากาศ','Readiness to change','ความพร้อมเปลี่ยนแปลง','Tension','ความตึงเครียด',
  '{"A":{"en":"Family","th":"ครอบครัว"},"B":{"en":"Process-bound","th":"ยึดขั้นตอน"},"C":{"en":"Development-focused","th":"มุ่งพัฒนา"},"D":{"en":"Target-driven","th":"มุ่งเป้า"}}',
  'Questionnaire','แบบสอบถาม','quarterly',NULL,false,false,'{"h":4,"v":2}'),
 ('O3',3,'Incentive system','ระบบแรงจูงใจ','Evaluation criteria','เกณฑ์การประเมิน','Reward target','เป้าของรางวัล',
  '{"A":{"en":"Individual","th":"รายบุคคล"},"B":{"en":"Skill-based","th":"ตามทักษะ"},"C":{"en":"Bonus","th":"โบนัส"},"D":{"en":"Profit-sharing","th":"แบ่งกำไร"}}',
  'MD answers, no salary figures','MD ตอบ ไม่มีตัวเลขเงินเดือน','yearly',NULL,false,false,NULL),
 ('O4',4,'Team work type','ลักษณะงานของทีม','Non-routine work','งานที่ไม่ซ้ำเดิม','Dependence on other teams','การพึ่งพาทีมอื่น',
  '{"A":{"en":"Orderly","th":"เป็นระเบียบ"},"B":{"en":"Complex","th":"ซับซ้อน"},"C":{"en":"Separate","th":"แยกกันทำ"},"D":{"en":"Interdependent","th":"พึ่งพากัน"}}',
  'Handoffs in the CRM','การส่งต่องานใน CRM','half',NULL,false,false,NULL),
 ('G1',5,'Leadership style','สไตล์ผู้นำ','Delegation','การมอบหมายงาน','Uncertainty avoidance','การหลีกเลี่ยงความไม่แน่นอน',
  '{"A":{"en":"Maestro","th":"มาเอสโตร"},"B":{"en":"Manager","th":"ผู้จัดการ"},"C":{"en":"Leader","th":"ผู้นำ"},"D":{"en":"Producer","th":"ผู้ผลิต"}}',
  'Team lead, team members and single-person-dependency groups','หัวหน้า ลูกทีม และกลุ่มที่พึ่งคนเดียว','quarterly',NULL,false,false,'{"h":4,"v":2}'),
 ('G2',6,'Team lead quality','คุณภาพหัวหน้า','Coaching','การโค้ช','Trust','ความไว้ใจ',
  '{"A":{"en":"Pushing to develop","th":"ต้องผลักดันให้พัฒนา"},"B":{"en":"Trusted but rarely teaches","th":"ไว้ใจได้แต่ไม่ค่อยสอน"},"C":{"en":"Teaches well but not yet trusted","th":"สอนเก่งแต่ยังไม่ได้ใจ"},"D":{"en":"Great Boss","th":"Great Boss"}}',
  'Team members and intern assessments','ลูกทีม และผลประเมินจากเด็กฝึกงาน','quarterly','G2',true,true,NULL),
 ('J1',7,'Right-sized job','งานที่พอดี','Flexibility','ความยืดหยุ่น','Workload fit','ภาระงานที่พอดี',
  '{"A":{"en":"Burnout risk","th":"เสี่ยงหมดไฟ"},"B":{"en":"Fit but tight","th":"พอดีแต่ตึง"},"C":{"en":"Flexible but overloaded","th":"ยืดหยุ่นแต่งานล้น"},"D":{"en":"The right job","th":"งานที่ใช่"}}',
  'CRM hours, groups looked after, trips and leave','ชั่วโมงใน CRM กลุ่มที่ดูแล ทริป และวันลา','monthly',NULL,false,false,NULL),
 ('M1',8,'AI readiness','ความพร้อมใช้ AI','Eagerness to learn','ความอยากเรียนรู้','AI skill','ทักษะใช้ AI',
  '{"A":{"en":"Do it step by step","th":"ค่อยๆ ทำทีละขั้น"},"B":{"en":"Find motivation","th":"หาแรงจูงใจ"},"C":{"en":"Send to training and coach","th":"ส่งอบรมและโค้ช"},"D":{"en":"Make them a teacher","th":"ให้เป็นคนสอน"}}',
  'Self-answered, plus the team lead checks 1 real piece of work','ตอบเอง และหัวหน้าตรวจงานจริง 1 ชิ้น','quarterly','M1',false,true,NULL),
 ('M2',9,'Strengths and growth','จุดแข็งและการเติบโต','Seeing a growth path','เห็นเส้นทางเติบโต','Using strengths','ได้ใช้จุดแข็ง',
  '{"A":{"en":"Disengagement risk","th":"เสี่ยงหมดใจ"},"B":{"en":"Capable but stuck","th":"เก่งแต่ติดอยู่กับที่"},"C":{"en":"Wants to grow but strengths unused","th":"อยากโตแต่ไม่ได้ใช้จุดแข็ง"},"D":{"en":"Meaningful work","th":"งานที่มีความหมาย"}}',
  'VIA and the aptitude map from LINE groups','VIA และแผนที่ความถนัดจากไลน์กลุ่ม','half',NULL,false,false,NULL),
 ('M3',10,'Results × helping each other','ผลงาน × การช่วยเหลือกัน','Helping colleagues','การช่วยเหลือเพื่อน','Results per role','ผลงานตามบทบาท',
  '{"A":{"en":"Look after closely","th":"ต้องดูแลใกล้ชิด"},"B":{"en":"Lone star","th":"เก่งเดี่ยว"},"C":{"en":"Kind but results not there yet","th":"ใจดีแต่ผลงานยังไม่ถึง"},"D":{"en":"Real team player","th":"คนทีมตัวจริง"}}',
  'CRM, LINE groups, thank-you button and colleague answers','CRM ไลน์กลุ่ม ปุ่มขอบคุณ และคำตอบจากเพื่อน','quarterly','M3',false,true,NULL),
 ('S1',11,'Customer trust','ความไว้ใจจากลูกค้า','Satisfaction','ความพึงพอใจ','Results delivered','ผลงานที่ส่งให้ลูกค้า',
  '{"A":{"en":"Risk of losing the customer","th":"เสี่ยงเสียลูกค้า"},"B":{"en":"Good work but no bond","th":"งานดีแต่ไม่ผูกพัน"},"C":{"en":"Customer loves us but results not there yet","th":"ลูกค้ารักแต่ผลงานยังไม่ถึง"},"D":{"en":"Partner the customer trusts","th":"คู่คิดที่ลูกค้าไว้ใจ"}}',
  'CRM and LINE group scores','CRM และคะแนนไลน์กลุ่ม','quarterly',NULL,false,false,NULL)
ON CONFLICT(code) DO NOTHING;

CREATE OR REPLACE FUNCTION tbs_matrix_def_json(d tbs_matrix_defs) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('code',d.code,'sort',d.sort,'titleEn',d.title_en,'titleTh',d.title_th,'hEn',d.h_en,'hTh',d.h_th,'vEn',d.v_en,'vTh',d.v_th,
  'boxes',d.boxes,'sourceEn',d.source_en,'sourceTh',d.source_th,'frequency',d.frequency,'surveyCode',d.survey_code,'active',d.active,'orgTarget',d.org_target,
  'updatedAt',d.updated_at,'updatedBy',d.updated_by);
$$;

CREATE OR REPLACE FUNCTION tbs_matrix_cycles(d tbs_matrix_defs) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH s AS (SELECT about FROM tbs_surveys WHERE code=d.survey_code),
 r AS (SELECT * FROM tbs_survey_rounds WHERE code=d.survey_code ORDER BY id DESC LIMIT 8),
 resp AS (SELECT x.round_id,x.user_id,x.about_user_id,CASE WHEN d.swap THEN x.y ELSE x.x END h,CASE WHEN d.swap THEN x.x ELSE x.y END v
  FROM tbs_survey_responses x JOIN r ON r.id=x.round_id),
 selfp AS (SELECT round_id,user_id,h,v FROM resp WHERE (SELECT about FROM s)='self'),
 oth AS (SELECT round_id,about_user_id AS user_id,round(avg(h),2) h,round(avg(v),2) v,count(*) n FROM resp
  WHERE (SELECT about FROM s)='lead' AND about_user_id IS NOT NULL GROUP BY 1,2),
 peer AS (SELECT e.user_id,COALESCE((SELECT ro.role FROM tbs_employee_roles ro WHERE ro.user_id=e.user_id ORDER BY ro.time_share DESC,ro.role LIMIT 1),NULLIF(e.department,''),'all') grp
  FROM tbs_employees e WHERE COALESCE(e.status,'active')='active'),
 peer2 AS (SELECT user_id,CASE WHEN count(*) OVER (PARTITION BY grp)>=3 THEN grp ELSE 'all' END grp FROM peer),
 kc AS (SELECT r.id AS round_id,p.user_id,p.grp,(SELECT count(*) FROM tbs_kudos k WHERE k.to_user_id=p.user_id AND k.hidden_at IS NULL
   AND k.created_at>=r.opened_at AND k.created_at<COALESCE(r.closed_at,'infinity')) n FROM r CROSS JOIN peer2 p WHERE d.code='M3'),
 kr AS (SELECT round_id,user_id,n,rank() OVER (PARTITION BY round_id,grp ORDER BY n)-1 AS lo,count(*) OVER (PARTITION BY round_id,grp,n) AS eq,count(*) OVER (PARTITION BY round_id,grp) AS tot FROM kc),
 dat AS (SELECT round_id,user_id,n,round(CASE WHEN tot<=1 THEN 3 ELSE 1+4*(lo+(eq-1)/2.0)/(tot-1) END,2) h FROM kr),
 adj AS (SELECT a.round_id,a.user_id,
   sum(a.delta) FILTER (WHERE a.axis='h') dh,sum(a.delta) FILTER (WHERE a.axis='v') dv,
   max(a.reason) FILTER (WHERE a.axis='h') rh,max(a.reason) FILTER (WHERE a.axis='v') rv,
   max(a.set_by) FILTER (WHERE a.axis='h') bh,max(a.set_by) FILTER (WHERE a.axis='v') bv
  FROM tbs_matrix_adjust a JOIN r ON r.id=a.round_id GROUP BY 1,2),
 ids AS (SELECT round_id,user_id FROM selfp UNION SELECT round_id,user_id FROM oth UNION SELECT round_id,user_id FROM dat WHERE EXISTS(SELECT 1 FROM selfp x WHERE x.round_id=dat.round_id AND x.user_id=dat.user_id)),
 pts AS (SELECT i.round_id,i.user_id,sp.h sh,sp.v sv,o.h oh,o.v ov,o.n onum,dt.h dh,dt.n dn,a.dh adh,a.dv adv,a.rh,a.rv,a.bh,a.bv,
   (SELECT avg(z) FROM unnest(ARRAY[sp.h,o.h,dt.h]) z) bh0,(SELECT avg(z) FROM unnest(ARRAY[sp.v,o.v]) z) bv0
  FROM ids i LEFT JOIN selfp sp USING(round_id,user_id) LEFT JOIN oth o USING(round_id,user_id) LEFT JOIN dat dt USING(round_id,user_id) LEFT JOIN adj a USING(round_id,user_id)),
 fin AS (SELECT p.*,round(least(5,greatest(1,bh0+COALESCE(adh,0))),2) fh,round(least(5,greatest(1,bv0+COALESCE(adv,0))),2) fv FROM pts p WHERE bh0 IS NOT NULL AND bv0 IS NOT NULL)
 SELECT COALESCE(jsonb_agg(jsonb_build_object('roundId',r.id,'openedAt',r.opened_at,'closedAt',r.closed_at,
   'org',(SELECT jsonb_build_object('h',round(avg(f.fh),2),'v',round(avg(f.fv),2),'n',count(*)) FROM fin f WHERE f.round_id=r.id HAVING count(*)>0),
   'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('userId',f.user_id,'name',tbs_attendance_name(f.user_id),'department',e.department,'h',f.fh,'v',f.fv,
     'self',CASE WHEN f.sh IS NOT NULL THEN jsonb_build_object('h',f.sh,'v',f.sv) END,
     'others',CASE WHEN f.oh IS NOT NULL THEN jsonb_build_object('h',f.oh,'v',f.ov,'n',f.onum) END,
     'data',CASE WHEN f.dh IS NOT NULL THEN jsonb_build_object('h',f.dh,'thanks',f.dn) END,
     'adjust',CASE WHEN f.adh IS NOT NULL OR f.adv IS NOT NULL THEN jsonb_build_object('h',f.adh,'v',f.adv,'reasonH',f.rh,'reasonV',f.rv,'byH',f.bh,'byV',f.bv) END)
     ORDER BY e.department NULLS LAST,tbs_attendance_name(f.user_id)),'[]'::jsonb)
    FROM fin f JOIN tbs_employees e ON e.user_id=f.user_id WHERE f.round_id=r.id))
  ORDER BY r.id DESC),'[]'::jsonb) FROM r;
$$;

CREATE OR REPLACE FUNCTION tbs_matrix_overview() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,
  'defs',(SELECT COALESCE(jsonb_agg(tbs_matrix_def_json(d)||jsonb_build_object('cycles',CASE WHEN d.active AND d.survey_code IS NOT NULL THEN tbs_matrix_cycles(d) ELSE '[]'::jsonb END) ORDER BY d.sort),'[]'::jsonb) FROM tbs_matrix_defs d),
  'goals',(SELECT COALESCE(jsonb_agg(jsonb_build_object('code',g.code,'userId',g.user_id,'h',g.h,'v',g.v,'note',g.note,'setBy',g.set_by,'setAt',g.set_at)),'[]'::jsonb) FROM tbs_matrix_goals g),
  'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',e.user_id,'name',tbs_attendance_name(e.user_id),'department',e.department) ORDER BY e.department NULLS LAST,tbs_attendance_name(e.user_id)),'[]'::jsonb)
   FROM tbs_employees e WHERE COALESCE(e.status,'active')='active'));
$$;

CREATE OR REPLACE FUNCTION tbs_matrix_admin(op text,b jsonb,actor text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE d tbs_matrix_defs%ROWTYPE; k text; rid integer; ax text; dl integer; why text; BEGIN
 IF op='matrix-overview' THEN RETURN tbs_matrix_overview(); END IF;
 IF op='matrix-def-save' THEN
  SELECT * INTO d FROM tbs_matrix_defs WHERE code=b->>'code' FOR UPDATE;
  IF d.code IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Matrix not found.'); END IF;
  FOREACH k IN ARRAY ARRAY['titleEn','titleTh','hEn','hTh','vEn','vTh'] LOOP
   IF length(btrim(COALESCE(b->>k,''))) NOT BETWEEN 1 AND 80 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Fill in every name, in English and Thai.'); END IF;
  END LOOP;
  IF jsonb_typeof(b->'boxes')<>'object' OR EXISTS(SELECT 1 FROM unnest(ARRAY['A','B','C','D']) q WHERE length(btrim(COALESCE(b#>>ARRAY['boxes',q,'en'],''))) NOT BETWEEN 1 AND 60 OR length(btrim(COALESCE(b#>>ARRAY['boxes',q,'th'],''))) NOT BETWEEN 1 AND 60) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Name all 4 boxes, in English and Thai.');
  END IF;
  IF COALESCE(b->>'frequency','') NOT IN ('monthly','quarterly','half','yearly') THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose how often.'); END IF;
  IF jsonb_typeof(b->'active')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  IF (b->>'active')::boolean AND d.survey_code IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','This matrix has no question set or data source yet.'); END IF;
  IF b->'orgTarget' IS NOT NULL AND jsonb_typeof(b->'orgTarget')<>'null' AND (jsonb_typeof(b#>'{orgTarget,h}')<>'number' OR jsonb_typeof(b#>'{orgTarget,v}')<>'number'
   OR (b#>>'{orgTarget,h}')::numeric NOT BETWEEN 1 AND 5 OR (b#>>'{orgTarget,v}')::numeric NOT BETWEEN 1 AND 5) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','The target must be between 1 and 5 on both axes.');
  END IF;
  UPDATE tbs_matrix_defs SET title_en=btrim(b->>'titleEn'),title_th=btrim(b->>'titleTh'),h_en=btrim(b->>'hEn'),h_th=btrim(b->>'hTh'),v_en=btrim(b->>'vEn'),v_th=btrim(b->>'vTh'),
   boxes=jsonb_build_object('A',jsonb_build_object('en',btrim(b#>>'{boxes,A,en}'),'th',btrim(b#>>'{boxes,A,th}')),'B',jsonb_build_object('en',btrim(b#>>'{boxes,B,en}'),'th',btrim(b#>>'{boxes,B,th}')),
    'C',jsonb_build_object('en',btrim(b#>>'{boxes,C,en}'),'th',btrim(b#>>'{boxes,C,th}')),'D',jsonb_build_object('en',btrim(b#>>'{boxes,D,en}'),'th',btrim(b#>>'{boxes,D,th}'))),
   frequency=b->>'frequency',active=(b->>'active')::boolean,
   org_target=CASE WHEN jsonb_typeof(b->'orgTarget')='object' THEN jsonb_build_object('h',round((b#>>'{orgTarget,h}')::numeric,2),'v',round((b#>>'{orgTarget,v}')::numeric,2)) END,
   updated_at=now(),updated_by=actor WHERE code=d.code;
  RETURN tbs_matrix_overview();
 END IF;
 IF op='matrix-goal-save' THEN
  IF NOT EXISTS(SELECT 1 FROM tbs_matrix_defs WHERE code=b->>'code') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Matrix not found.'); END IF;
  IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=b->>'userId') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  IF jsonb_typeof(b->'goal')='null' THEN
   DELETE FROM tbs_matrix_goals WHERE code=b->>'code' AND user_id=b->>'userId';
  ELSE
   IF jsonb_typeof(b#>'{goal,h}')<>'number' OR jsonb_typeof(b#>'{goal,v}')<>'number' OR (b#>>'{goal,h}')::numeric NOT BETWEEN 1 AND 5 OR (b#>>'{goal,v}')::numeric NOT BETWEEN 1 AND 5 THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','The target must be between 1 and 5 on both axes.');
   END IF;
   IF length(COALESCE(b->>'note',''))>500 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Keep the note under 500 characters.'); END IF;
   INSERT INTO tbs_matrix_goals(code,user_id,h,v,note,set_by) VALUES(b->>'code',b->>'userId',round((b#>>'{goal,h}')::numeric,2),round((b#>>'{goal,v}')::numeric,2),NULLIF(btrim(b->>'note'),''),actor)
    ON CONFLICT(code,user_id) DO UPDATE SET h=EXCLUDED.h,v=EXCLUDED.v,note=EXCLUDED.note,set_by=EXCLUDED.set_by,set_at=now();
  END IF;
  RETURN tbs_matrix_overview();
 END IF;
 IF op='matrix-adjust' THEN
  rid:=NULLIF(b->>'roundId','')::integer; ax:=b->>'axis'; dl:=NULLIF(b->>'delta','')::integer; why:=btrim(COALESCE(b->>'reason',''));
  IF NOT EXISTS(SELECT 1 FROM tbs_survey_rounds r JOIN tbs_matrix_defs md ON md.survey_code=r.code WHERE r.id=rid) THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Cycle not found.'); END IF;
  IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=b->>'userId') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  IF COALESCE(ax,'') NOT IN ('h','v') OR dl IS NULL OR dl NOT IN (-1,0,1) THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Adjust by -1, 0 or +1 on one axis.'); END IF;
  IF dl=0 THEN
   DELETE FROM tbs_matrix_adjust WHERE round_id=rid AND user_id=b->>'userId' AND axis=ax;
  ELSE
   IF length(why) NOT BETWEEN 5 AND 300 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Give a reason (5 to 300 characters).'); END IF;
   INSERT INTO tbs_matrix_adjust(round_id,user_id,axis,delta,reason,set_by) VALUES(rid,b->>'userId',ax,dl,why,actor)
    ON CONFLICT(round_id,user_id,axis) DO UPDATE SET delta=EXCLUDED.delta,reason=EXCLUDED.reason,set_by=EXCLUDED.set_by,set_at=now();
  END IF;
  RETURN tbs_matrix_overview();
 END IF;
 RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown matrix operation.');
END $$;

CREATE OR REPLACE FUNCTION tbs_matrix_mine(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT COALESCE(jsonb_agg(m ORDER BY (m->>'sort')::int),'[]'::jsonb) FROM (
  SELECT jsonb_build_object('code',d.code,'sort',d.sort,'titleEn',d.title_en,'titleTh',d.title_th,'hEn',d.h_en,'hTh',d.h_th,'vEn',d.v_en,'vTh',d.v_th,'boxes',d.boxes,
   'path',(SELECT COALESCE(jsonb_agg(jsonb_build_object('roundId',c->'roundId','openedAt',c->'openedAt','h',p->'h','v',p->'v') ORDER BY (c->>'roundId')::int),'[]'::jsonb)
     FROM jsonb_array_elements(tbs_matrix_cycles(d)) c CROSS JOIN LATERAL jsonb_array_elements(c->'people') p
     WHERE p->>'userId'=uid AND (p->'others' IS NULL OR jsonb_typeof(p->'others')='null' OR (p#>>'{others,n}')::int>=3)),
   'goal',(SELECT jsonb_build_object('h',g.h,'v',g.v,'note',g.note) FROM tbs_matrix_goals g WHERE g.code=d.code AND g.user_id=uid)) m
  FROM tbs_matrix_defs d WHERE d.active AND d.survey_code IS NOT NULL) x
 WHERE jsonb_array_length(m->'path')>0 OR m->'goal' IS NOT NULL AND jsonb_typeof(m->'goal')<>'null';
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_voice_employee_before_matrix(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_voice_employee(text,jsonb) RENAME TO tbs_voice_employee_before_matrix;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_voice_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb:=tbs_voice_employee_before_matrix(operation,payload); BEGIN
 IF COALESCE((r->>'ok')::boolean,false) AND COALESCE((r->>'access')::boolean,false) THEN
  r:=r||jsonb_build_object('matrices',tbs_matrix_mine(tbs_resolve_employee(payload->>'accountId')));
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
  IF op='voice-summary-save' THEN UPDATE tbs_voice_summaries SET updated_by=tag,published_by=CASE WHEN published_by=a.username THEN tag ELSE published_by END WHERE month=to_date(b->>'month'||'-01','YYYY-MM-DD') AND updated_by=a.username; END IF;
  IF op='voice-survey-save' THEN UPDATE tbs_survey_edits SET edited_by=tag WHERE edited_by=a.username; END IF;
  IF COALESCE((r->>'ok')::boolean,false) AND NOT (op='rollover' AND b->>'action'='preview') THEN
   INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op||COALESCE('-'||NULLIF(b->>'action',''),''),
    left(concat_ws(' · ',NULLIF(b->>'id',''),NULLIF(b->>'requestId',''),NULLIF(b->>'userId',''),NULLIF(b->>'year',''),NULLIF(b->>'sourceYear',''),NULLIF(b->>'confirmation',''),NULLIF(b->>'code',''),NULLIF(b->>'ids',''),NULLIF(b->>'month',''),NULLIF(b->>'roundId',''),NULLIF(b->>'axis',''),who),300));
  END IF;
 END IF;
 RETURN r;
END $$;
COMMIT;
