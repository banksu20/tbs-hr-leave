BEGIN;
CREATE TABLE IF NOT EXISTS tbs_bigfive_taken(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 taken_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO tbs_bigfive_taken(user_id,taken_at) SELECT user_id,taken_at FROM tbs_bigfive_results ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION tbs_bigfive_mark_taken() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO tbs_bigfive_taken(user_id,taken_at) VALUES(NEW.user_id,NEW.taken_at) ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tbs_bigfive_mark_taken ON tbs_bigfive_results;
CREATE TRIGGER tbs_bigfive_mark_taken AFTER INSERT ON tbs_bigfive_results FOR EACH ROW EXECUTE FUNCTION tbs_bigfive_mark_taken();

CREATE TABLE IF NOT EXISTS tbs_oejts_items(
 n smallint PRIMARY KEY,
 left_en text NOT NULL,
 right_en text NOT NULL,
 left_th text NOT NULL,
 right_th text NOT NULL,
 scale text NOT NULL CHECK(scale IN ('IE','SN','FT','JP')),
 sign smallint NOT NULL CHECK(sign IN (-1,1))
);
INSERT INTO tbs_oejts_items(n,left_en,right_en,left_th,right_th,scale,sign) VALUES
 (1,'makes lists','relies on memory','จดเป็นรายการ','อาศัยความจำ','JP',1),
 (2,'sceptical','wants to believe','ขี้สงสัย','อยากเชื่อ','FT',-1),
 (3,'bored by time alone','needs time alone','เบื่อเมื่ออยู่คนเดียว','ต้องการเวลาอยู่คนเดียว','IE',-1),
 (4,'accepts things as they are','unsatisfied with the ways things are','ยอมรับสิ่งต่าง ๆ ตามที่เป็น','ไม่พอใจกับสิ่งที่เป็นอยู่','SN',1),
 (5,'keeps a clean room','just puts stuff where ever','เก็บห้องให้สะอาด','วางของไว้ตรงไหนก็ได้','JP',1),
 (6,'thinks "robotic" is an insult','strives to have a mechanical mind','คิดว่าคำว่า "เหมือนหุ่นยนต์" เป็นคำดูถูก','พยายามคิดอย่างเป็นระบบเหมือนเครื่องจักร','FT',1),
 (7,'energetic','mellow','กระฉับกระเฉง','สบาย ๆ เนิบ ๆ','IE',-1),
 (8,'prefer to take multiple choice test','prefer essay answers','ชอบข้อสอบแบบเลือกตอบ','ชอบข้อสอบแบบเขียนตอบ','SN',1),
 (9,'chaotic','organized','ยุ่งเหยิง','เป็นระเบียบ','JP',-1),
 (10,'easily hurt','thick-skinned','เสียใจง่าย','ไม่ค่อยหวั่นไหว','FT',1),
 (11,'works best in groups','works best alone','ทำงานได้ดีที่สุดเมื่ออยู่เป็นกลุ่ม','ทำงานได้ดีที่สุดเมื่ออยู่คนเดียว','IE',-1),
 (12,'focused on the present','focused on the future','โฟกัสที่ปัจจุบัน','โฟกัสที่อนาคต','SN',1),
 (13,'plans far ahead','plans at the last minute','วางแผนล่วงหน้านาน','วางแผนนาทีสุดท้าย','JP',1),
 (14,'wants people''s respect','wants their love','อยากให้คนเคารพ','อยากให้คนรัก','FT',-1),
 (15,'gets worn out by parties','gets fired up by parties','งานปาร์ตี้ทำให้เหนื่อย','งานปาร์ตี้ทำให้มีพลัง','IE',1),
 (16,'fits in','stands out','กลมกลืนกับคนอื่น','โดดเด่นจากคนอื่น','SN',1),
 (17,'keeps options open','commits','เปิดทางเลือกไว้','ตัดสินใจแล้วยึดตามนั้น','JP',-1),
 (18,'wants to be good at fixing things','wants to be good at fixing people','อยากเก่งเรื่องแก้ปัญหาสิ่งของ','อยากเก่งเรื่องช่วยแก้ปัญหาของคน','FT',-1),
 (19,'talks more','listens more','พูดมากกว่าฟัง','ฟังมากกว่าพูด','IE',-1),
 (20,'when describing an event, will tell people what happened','when describing an event, will tell people what it meant','เวลาเล่าเรื่อง จะเล่าว่าเกิดอะไรขึ้น','เวลาเล่าเรื่อง จะเล่าว่าเรื่องนั้นมีความหมายอย่างไร','SN',1),
 (21,'gets work done right away','procrastinates','ทำงานให้เสร็จทันที','ผัดวันประกันพรุ่ง','JP',1),
 (22,'follows the heart','follows the head','ทำตามหัวใจ','ทำตามเหตุผล','FT',1),
 (23,'stays at home','goes out on the town','อยู่บ้าน','ออกไปเที่ยวข้างนอก','IE',1),
 (24,'wants the big picture','wants the details','อยากเห็นภาพรวม','อยากรู้รายละเอียด','SN',-1),
 (25,'improvises','prepares','ด้นสด','เตรียมตัวก่อน','JP',-1),
 (26,'bases morality on justice','bases morality on compassion','ตัดสินถูกผิดด้วยความยุติธรรม','ตัดสินถูกผิดด้วยความเมตตา','FT',-1),
 (27,'finds it difficult to yell very loudly','yelling to others when they are far away comes naturally','ตะโกนเสียงดังมาก ๆ ได้ยาก','ตะโกนเรียกคนที่อยู่ไกลได้อย่างเป็นธรรมชาติ','IE',1),
 (28,'theoretical','empirical','เน้นทฤษฎี','เน้นสิ่งที่พิสูจน์ได้จริง','SN',-1),
 (29,'works hard','plays hard','ทำงานเต็มที่','เที่ยวเล่นเต็มที่','JP',1),
 (30,'uncomfortable with emotions','values emotions','อึดอัดกับเรื่องอารมณ์','ให้คุณค่ากับอารมณ์ความรู้สึก','FT',-1),
 (31,'likes to perform in front of other people','avoids public speaking','ชอบแสดงต่อหน้าคนอื่น','หลีกเลี่ยงการพูดในที่สาธารณะ','IE',-1),
 (32,'likes to know "who?", "what?", "when?"','likes to know "why?"','อยากรู้ว่า "ใคร? อะไร? เมื่อไหร่?"','อยากรู้ว่า "ทำไม?"','SN',1)
ON CONFLICT(n) DO UPDATE SET left_en=EXCLUDED.left_en,right_en=EXCLUDED.right_en,left_th=EXCLUDED.left_th,right_th=EXCLUDED.right_th,scale=EXCLUDED.scale,sign=EXCLUDED.sign;

CREATE TABLE IF NOT EXISTS tbs_oejts_results(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 answers jsonb NOT NULL,
 scores jsonb NOT NULL,
 type text NOT NULL CHECK(type ~ '^[EI][SN][FT][JP]$'),
 taken_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tbs_oejts_taken(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 taken_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION tbs_oejts_score(a jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
 WITH s AS (
  SELECT i.scale,CASE i.scale WHEN 'IE' THEN 30 WHEN 'SN' THEN 12 WHEN 'FT' THEN 30 ELSE 18 END+sum(i.sign*(a->>i.n::text)::int) v
  FROM tbs_oejts_items i GROUP BY i.scale)
 SELECT jsonb_build_object('scores',jsonb_object_agg(scale,v),
  'type',(SELECT CASE WHEN v>24 THEN 'E' ELSE 'I' END FROM s WHERE scale='IE')||(SELECT CASE WHEN v>24 THEN 'N' ELSE 'S' END FROM s WHERE scale='SN')
   ||(SELECT CASE WHEN v>24 THEN 'T' ELSE 'F' END FROM s WHERE scale='FT')||(SELECT CASE WHEN v>24 THEN 'P' ELSE 'J' END FROM s WHERE scale='JP'))
 FROM s;
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_assess_employee_before_once(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_assess_employee(text,jsonb) RENAME TO tbs_assess_employee_before_once;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_assess_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text:=tbs_resolve_employee(payload->>'accountId'); r jsonb; a jsonb; sc jsonb; bf boolean; oj boolean; BEGIN
 IF uid IS NOT NULL AND operation IN ('assess-bigfive','assess-oejts') THEN PERFORM pg_advisory_xact_lock(hashtext('tbs-assess:'||uid)); END IF;
 bf:=uid IS NOT NULL AND EXISTS(SELECT 1 FROM tbs_bigfive_taken WHERE user_id=uid) AND NOT EXISTS(SELECT 1 FROM tbs_bigfive_results WHERE user_id=uid);
 IF operation='assess-bigfive' AND bf AND tbs_assess_access(uid) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',409,'error','You have done this test before. Ask HR to reopen it.');
 END IF;
 IF operation='assess-oejts' THEN
  IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
   RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
  END IF;
  IF NOT tbs_assess_access(uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Not open yet.'); END IF;
  IF NOT EXISTS(SELECT 1 FROM tbs_assess_consent WHERE user_id=uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Please agree first.'); END IF;
  IF EXISTS(SELECT 1 FROM tbs_oejts_taken WHERE user_id=uid) OR EXISTS(SELECT 1 FROM tbs_oejts_results WHERE user_id=uid) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',409,'error','You have done this test before. Ask HR to reopen it.');
  END IF;
  a:=payload->'answers';
  IF jsonb_typeof(a)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(a))<>(SELECT count(*) FROM tbs_oejts_items)
   OR EXISTS(SELECT 1 FROM tbs_oejts_items i WHERE CASE WHEN jsonb_typeof(a->i.n::text)='number' THEN (a->>i.n::text)::numeric NOT IN (1,2,3,4,5) ELSE true END) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Answer every question.');
  END IF;
  sc:=tbs_oejts_score(a);
  INSERT INTO tbs_oejts_results(user_id,answers,scores,type) VALUES(uid,a,sc->'scores',sc->>'type');
  INSERT INTO tbs_oejts_taken(user_id) VALUES(uid) ON CONFLICT DO NOTHING;
  r:=tbs_assess_employee_before_once('assess-state',payload);
 ELSE
  r:=tbs_assess_employee_before_once(operation,payload);
  IF operation='assess-withdraw' AND (r->>'ok')='true' THEN DELETE FROM tbs_oejts_results WHERE user_id=uid; END IF;
 END IF;
 IF (r->>'ok')='true' AND (r->>'access')='true' THEN
  bf:=EXISTS(SELECT 1 FROM tbs_bigfive_taken WHERE user_id=uid) AND NOT EXISTS(SELECT 1 FROM tbs_bigfive_results WHERE user_id=uid);
  oj:=EXISTS(SELECT 1 FROM tbs_oejts_taken WHERE user_id=uid) AND NOT EXISTS(SELECT 1 FROM tbs_oejts_results WHERE user_id=uid);
  r:=r||jsonb_build_object('locked',bf,'oejtsLocked',oj,
   'oejts',(SELECT jsonb_build_object('type',o.type,'scores',o.scores,'takenAt',o.taken_at) FROM tbs_oejts_results o WHERE o.user_id=uid),
   'oejtsItems',CASE WHEN NOT oj AND EXISTS(SELECT 1 FROM tbs_assess_consent WHERE user_id=uid) AND NOT EXISTS(SELECT 1 FROM tbs_oejts_results WHERE user_id=uid)
    THEN (SELECT jsonb_agg(jsonb_build_object('n',i.n,'leftEn',i.left_en,'rightEn',i.right_en,'leftTh',i.left_th,'rightTh',i.right_th) ORDER BY i.n) FROM tbs_oejts_items i) END);
  IF bf THEN r:=r||jsonb_build_object('items',NULL); END IF;
 END IF;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION tbs_assess_with_oejts(r jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN jsonb_typeof(r->'people')='array' THEN r||jsonb_build_object('people',COALESCE((SELECT jsonb_agg(x.p||jsonb_build_object(
   'oejts',o.type,'oejtsScores',o.scores,'oejtsAt',o.taken_at,
   'bigfiveLocked',EXISTS(SELECT 1 FROM tbs_bigfive_taken t WHERE t.user_id=x.p->>'id') AND jsonb_typeof(x.p->'bigfive') IS DISTINCT FROM 'object',
   'oejtsLocked',EXISTS(SELECT 1 FROM tbs_oejts_taken t WHERE t.user_id=x.p->>'id') AND o.user_id IS NULL) ORDER BY x.k)
  FROM jsonb_array_elements(r->'people') WITH ORDINALITY x(p,k) LEFT JOIN tbs_oejts_results o ON o.user_id=x.p->>'id'),'[]'::jsonb)) ELSE r END;
$$;

DO $$ BEGIN
 IF to_regprocedure('tbs_crm_hr_before_once(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_once;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); uid text:=b->>'userId'; r jsonb; aid uuid; BEGIN
 IF op IS NULL OR op NOT LIKE 'assess-%' THEN RETURN tbs_crm_hr_before_once(payload); END IF;
 IF op='assess-reset' AND b->>'part'='oejts' THEN
  r:=tbs_crm_hr_before_once(payload||jsonb_build_object('operation','assess-overview'));
  IF (r->>'ok') IS DISTINCT FROM 'true' THEN RETURN r; END IF;
  IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  DELETE FROM tbs_oejts_results WHERE user_id=uid;
  DELETE FROM tbs_oejts_taken WHERE user_id=uid;
  SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(aid,'crm-assess-reset-oejts',left(concat_ws(' · ',uid,btrim(COALESCE(payload->>'crmUser',''))),300));
  RETURN tbs_assess_with_oejts(tbs_assess_overview());
 END IF;
 r:=tbs_crm_hr_before_once(payload);
 IF (r->>'ok')='true' THEN
  IF op='assess-reset' THEN DELETE FROM tbs_bigfive_taken WHERE user_id=uid; END IF;
  IF op='assess-delete' THEN DELETE FROM tbs_oejts_results WHERE user_id=uid; END IF;
  IF op<>'assess-overview' THEN r:=tbs_assess_overview(); END IF;
  r:=tbs_assess_with_oejts(r);
 END IF;
 RETURN r;
END $$;
COMMIT;
