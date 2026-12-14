BEGIN;
CREATE TABLE IF NOT EXISTS tbs_assess_settings(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 enabled boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 updated_by text
);
INSERT INTO tbs_assess_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_assess_consent(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 version smallint NOT NULL DEFAULT 1,
 given_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tbs_bigfive_items(
 n smallint PRIMARY KEY,
 sub text NOT NULL,
 domain text NOT NULL CHECK(domain IN ('S','E','C','O','A')),
 keyed smallint NOT NULL CHECK(keyed IN (-1,1)),
 text_th text NOT NULL
);
INSERT INTO tbs_bigfive_items(n,sub,domain,keyed,text_th) VALUES
 (53,'S1','S',-1,'หงุดหงิดง่าย'),
 (30,'S1','S',-1,'อารมณ์เสียง่าย'),
 (48,'S1','S',-1,'อารมณ์แปรปรวนอยู่บ่อย ๆ'),
 (62,'S1','S',-1,'โกรธง่าย'),
 (39,'S1','S',-1,'อารมณ์เปลี่ยนแปลงบ่อย'),
 (43,'S1','S',1,'เป็นคนโกรธยาก'),
 (75,'S1','S',-1,'มักถูกอารมณ์ครอบงำ'),
 (20,'S1','S',-1,'อารมณ์ถูกกระทบกระเทือนได้ง่าย'),
 (35,'S1','S',1,'แทบจะไม่เคยหงุดหงิดรำคาญใจ'),
 (25,'S1','S',1,'อารมณ์มั่นคง'),
 (57,'S1','S',-1,'รู้สึกหดหู่อยู่บ่อย ๆ'),
 (89,'S1','S',-1,'ขี้บ่น'),
 (59,'E2','E',-1,'ไม่ใช่คนช่างคุย'),
 (13,'E2','E',-1,'เงียบ ๆ ไม่แสดงออก'),
 (50,'E2','E',-1,'เข้าไปพูดคุยกับคนอื่นก่อนไม่ค่อยเป็น'),
 (22,'E2','E',-1,'มักไม่มีเรื่องจะพูด'),
 (40,'E2','E',-1,'เงียบเมื่ออยู่ท่ามกลางคนแปลกหน้า'),
 (1,'E2','E',1,'เป็นสีสันของงานเลี้ยง'),
 (32,'E2','E',-1,'ไม่ชอบเป็นจุดสนใจ'),
 (17,'E2','E',1,'มักเริ่มคุยกับคนอื่นก่อน'),
 (74,'C3','C',1,'วางแผนและทำตามแผนอย่างเคร่งครัด'),
 (56,'C3','C',1,'ทำตามแผนที่วางไว้'),
 (38,'C3','C',1,'ปฏิบัติตามตารางเวลา'),
 (19,'C3','C',1,'จัดการงานให้เสร็จโดยไม่รีรอ'),
 (65,'C3','C',1,'จะไม่หยุดถ้าทุกอย่างยังไม่ดีสมบูรณ์แบบ'),
 (47,'C3','C',1,'งานของฉันต้องเป๊ะ / สมบูรณ์แบบ'),
 (3,'C3','C',1,'เตรียมตัวพร้อมเสมอ'),
 (12,'I4','O',1,'มีจินตนาการกระจ่างชัด'),
 (26,'I4','O',-1,'ไม่มีจินตนาการเจ๋ง ๆ'),
 (21,'I4','O',1,'มีไอเดียสุดยอด'),
 (44,'I4','O',-1,'จินตนาการถึงอะไร ๆ ไม่ค่อยออก'),
 (58,'I4','O',1,'มีความคิดหลากหลาย'),
 (90,'I4','O',1,'ชอบคิดทำอะไร ๆ ด้วยวิธีใหม่ ๆ'),
 (87,'A5','A',1,'ชอบช่วยเหลือคนอื่น'),
 (9,'A5','A',-1,'ไม่สนใจปัญหาของผู้อื่น'),
 (18,'A5','A',-1,'ไม่ค่อยแคร์ความรู้สึกของคนอื่น'),
 (82,'A5','A',1,'คิดถึงผู้อื่นก่อน'),
 (14,'A5','A',1,'เห็นอกเห็นใจผู้อื่น'),
 (33,'A5','A',1,'ให้เวลากับคนอื่น ๆ'),
 (88,'C6','C',1,'ชอบเก็บข้าวของให้เข้าที่เข้าทาง'),
 (79,'C6','C',-1,'ปล่อยให้ห้องรก'),
 (83,'C6','C',1,'ชอบความมีระเบียบเรียบร้อย'),
 (29,'C6','C',1,'ชอบความมีระเบียบ'),
 (24,'C6','C',-1,'ลืมเก็บของเข้าที่อยู่บ่อย ๆ'),
 (85,'I7','O',1,'ชอบอ่านเรื่องซับซ้อน ท้าทาย'),
 (54,'I7','O',-1,'หลีกเลี่ยงการอ่านเรื่องที่ซับซ้อน'),
 (67,'I7','O',1,'แลกเปลี่ยนเรียนรู้ถึงเรื่องที่ยากซับซ้อน'),
 (63,'I7','O',-1,'จะไม่วิเคราะห์เจาะลึกลงในเรื่องต่าง ๆ'),
 (42,'C8','C',-1,'ละเลยหน้าที่ตัวเอง'),
 (34,'C8','C',-1,'หลีกเลี่ยงงานในความรับผิดชอบ'),
 (61,'C8','C',-1,'ทำอะไรครึ่ง ๆ กลาง ๆ'),
 (71,'I9','O',1,'หัวไว'),
 (31,'I9','O',1,'เข้าใจอะไรได้เร็ว'),
 (81,'I9','O',1,'เก่งหลายอย่าง'),
 (8,'E10','E',1,'รู้สึกสบาย ๆ เมื่ออยู่ท่ามกลางคนอื่น'),
 (5,'E10','E',-1,'มักรู้สึกอึดอัดเมื่ออยู่ท่ามกลางคนอื่น'),
 (72,'E10','E',1,'รู้สึกสบาย ๆ เมื่ออยู่กับคนอื่น'),
 (4,'S11','S',-1,'เครียดง่าย'),
 (11,'S11','S',-1,'ขี้กังวล'),
 (70,'S11','S',-1,'รู้สึกถูกกดดันได้ง่าย')
ON CONFLICT(n) DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_bigfive_results(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 answers jsonb NOT NULL,
 scores jsonb NOT NULL,
 taken_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tbs_via_strengths(
 key text PRIMARY KEY,
 sort smallint NOT NULL,
 en text NOT NULL,
 th text NOT NULL
);
INSERT INTO tbs_via_strengths(key,sort,en,th) VALUES
 ('creativity',1,'Creativity','ความคิดสร้างสรรค์'),
 ('curiosity',2,'Curiosity','ความอยากรู้อยากเห็น'),
 ('judgment',3,'Judgment','การใช้วิจารณญาณ'),
 ('love_of_learning',4,'Love of learning','ความรักในการเรียนรู้'),
 ('perspective',5,'Perspective','มุมมองกว้างไกล'),
 ('bravery',6,'Bravery','ความกล้าหาญ'),
 ('perseverance',7,'Perseverance','ความเพียร'),
 ('honesty',8,'Honesty','ความซื่อสัตย์'),
 ('zest',9,'Zest','ความกระตือรือร้น'),
 ('love',10,'Love','ความรัก'),
 ('kindness',11,'Kindness','ความมีน้ำใจ'),
 ('social_intelligence',12,'Social intelligence','ความฉลาดทางสังคม'),
 ('teamwork',13,'Teamwork','การทำงานเป็นทีม'),
 ('fairness',14,'Fairness','ความยุติธรรม'),
 ('leadership',15,'Leadership','ภาวะผู้นำ'),
 ('forgiveness',16,'Forgiveness','การให้อภัย'),
 ('humility',17,'Humility','ความถ่อมตน'),
 ('prudence',18,'Prudence','ความรอบคอบ'),
 ('self_regulation',19,'Self-regulation','การควบคุมตนเอง'),
 ('beauty',20,'Appreciation of beauty & excellence','ความซาบซึ้งในความงามและความเป็นเลิศ'),
 ('gratitude',21,'Gratitude','ความรู้สึกขอบคุณ'),
 ('hope',22,'Hope','ความหวัง'),
 ('humor',23,'Humor','อารมณ์ขัน'),
 ('spirituality',24,'Spirituality','ความศรัทธา')
ON CONFLICT(key) DO NOTHING;

CREATE TABLE IF NOT EXISTS tbs_via_results(
 user_id text PRIMARY KEY REFERENCES tbs_employees(user_id) ON DELETE CASCADE,
 top5 text[] NOT NULL CHECK(cardinality(top5)=5),
 saved_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION tbs_assess_access(uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT enabled FROM tbs_assess_settings WHERE singleton),false) OR EXISTS(SELECT 1 FROM tbs_voice_testers WHERE user_id=uid);
$$;

CREATE OR REPLACE FUNCTION tbs_assess_wipe(uid text) RETURNS void LANGUAGE sql AS $$
 DELETE FROM tbs_bigfive_results WHERE user_id=uid;
 DELETE FROM tbs_via_results WHERE user_id=uid;
 DELETE FROM tbs_assess_consent WHERE user_id=uid;
$$;

CREATE OR REPLACE FUNCTION tbs_assess_left() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF COALESCE(NEW.status,'active')<>'active' AND COALESCE(OLD.status,'active')='active' THEN PERFORM tbs_assess_wipe(NEW.user_id); END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tbs_assess_left ON tbs_employees;
CREATE TRIGGER tbs_assess_left AFTER UPDATE OF status ON tbs_employees FOR EACH ROW EXECUTE FUNCTION tbs_assess_left();

CREATE OR REPLACE FUNCTION tbs_bigfive_score(answers jsonb) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_object_agg(domain,v) FROM (
  SELECT i.domain,round(avg(CASE WHEN i.keyed=1 THEN (answers->>i.n::text)::numeric ELSE 6-(answers->>i.n::text)::numeric END),2) v
  FROM tbs_bigfive_items i GROUP BY i.domain) x;
$$;

CREATE OR REPLACE FUNCTION tbs_assess_state(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,'access',true,
  'consent',(SELECT jsonb_build_object('givenAt',c.given_at) FROM tbs_assess_consent c WHERE c.user_id=uid),
  'bigfive',(SELECT jsonb_build_object('scores',b.scores,'takenAt',b.taken_at) FROM tbs_bigfive_results b WHERE b.user_id=uid),
  'via',(SELECT jsonb_build_object('top5',to_jsonb(v.top5),'savedAt',v.saved_at) FROM tbs_via_results v WHERE v.user_id=uid),
  'strengths',(SELECT jsonb_agg(jsonb_build_object('key',s.key,'en',s.en,'th',s.th) ORDER BY s.sort) FROM tbs_via_strengths s),
  'items',CASE WHEN EXISTS(SELECT 1 FROM tbs_assess_consent WHERE user_id=uid) AND NOT EXISTS(SELECT 1 FROM tbs_bigfive_results WHERE user_id=uid)
   THEN (SELECT jsonb_agg(jsonb_build_object('n',i.n,'th',i.text_th) ORDER BY i.n) FROM tbs_bigfive_items i) END);
$$;

CREATE OR REPLACE FUNCTION tbs_assess_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE uid text:=tbs_resolve_employee(payload->>'accountId'); a jsonb; picks text[]; BEGIN
 IF uid IS NULL OR NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid AND COALESCE(status,'active')='active') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Your employee account is not active.');
 END IF;
 IF NOT tbs_assess_access(uid) THEN
  IF operation='assess-state' THEN RETURN jsonb_build_object('ok',true,'access',false); END IF;
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Not open yet.');
 END IF;
 PERFORM pg_advisory_xact_lock(hashtext('tbs-assess:'||uid));
 IF operation='assess-consent' THEN
  INSERT INTO tbs_assess_consent(user_id) VALUES(uid) ON CONFLICT(user_id) DO NOTHING;
 ELSIF operation='assess-withdraw' THEN
  PERFORM tbs_assess_wipe(uid);
 ELSIF operation IN ('assess-bigfive','assess-via') THEN
  IF NOT EXISTS(SELECT 1 FROM tbs_assess_consent WHERE user_id=uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Please agree first.'); END IF;
  IF operation='assess-bigfive' THEN
   IF EXISTS(SELECT 1 FROM tbs_bigfive_results WHERE user_id=uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','You have already done this test.'); END IF;
   a:=payload->'answers';
   IF jsonb_typeof(a)<>'object' OR EXISTS(SELECT 1 FROM tbs_bigfive_items i WHERE CASE WHEN jsonb_typeof(a->i.n::text)='number' THEN (a->>i.n::text)::numeric NOT IN (1,2,3,4,5) ELSE true END)
    OR (SELECT count(*) FROM jsonb_object_keys(a))<>(SELECT count(*) FROM tbs_bigfive_items) THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Answer every question.');
   END IF;
   INSERT INTO tbs_bigfive_results(user_id,answers,scores) VALUES(uid,a,tbs_bigfive_score(a));
  ELSE
   IF jsonb_typeof(payload->'top5')<>'array' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Pick your top 5.'); END IF;
   SELECT array_agg(x ORDER BY o) INTO picks FROM jsonb_array_elements_text(payload->'top5') WITH ORDINALITY t(x,o);
   IF cardinality(picks)<>5 OR (SELECT count(DISTINCT x) FROM unnest(picks) x)<>5 OR EXISTS(SELECT 1 FROM unnest(picks) x WHERE x NOT IN (SELECT key FROM tbs_via_strengths)) THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Pick 5 different strengths.');
   END IF;
   INSERT INTO tbs_via_results(user_id,top5) VALUES(uid,picks) ON CONFLICT(user_id) DO UPDATE SET top5=EXCLUDED.top5,saved_at=now();
  END IF;
 ELSIF operation<>'assess-state' THEN
  RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown request.');
 END IF;
 RETURN tbs_assess_state(uid);
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_cancellation_before_assess(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_cancellation(text,jsonb) RENAME TO tbs_cancellation_before_assess;
 END IF;
 IF to_regprocedure('tbs_crm_hr_before_assess(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_hr(jsonb) RENAME TO tbs_crm_hr_before_assess;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_cancellation(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 IF operation LIKE 'assess-%' THEN RETURN tbs_assess_employee(operation,payload); END IF;
 RETURN tbs_cancellation_before_assess(operation,payload);
END $$;

CREATE OR REPLACE FUNCTION tbs_assess_overview() RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,
  'enabled',(SELECT enabled FROM tbs_assess_settings WHERE singleton),
  'strengths',(SELECT jsonb_agg(jsonb_build_object('key',s.key,'en',s.en,'th',s.th) ORDER BY s.sort) FROM tbs_via_strengths s),
  'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',e.user_id,'name',tbs_attendance_name(e.user_id),'department',e.department,
    'tester',EXISTS(SELECT 1 FROM tbs_voice_testers t WHERE t.user_id=e.user_id),
    'consentAt',c.given_at,'bigfive',b.scores,'bigfiveAt',b.taken_at,'via',to_jsonb(v.top5),'viaAt',v.saved_at)
    ORDER BY c.given_at IS NULL,e.department NULLS LAST,tbs_attendance_name(e.user_id)),'[]'::jsonb)
   FROM tbs_employees e LEFT JOIN tbs_assess_consent c ON c.user_id=e.user_id LEFT JOIN tbs_bigfive_results b ON b.user_id=e.user_id LEFT JOIN tbs_via_results v ON v.user_id=e.user_id
   WHERE COALESCE(e.status,'active')='active'));
$$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80); tag text; aid uuid; uid text; BEGIN
 IF op IS NULL OR op NOT LIKE 'assess-%' THEN RETURN tbs_crm_hr_before_assess(payload); END IF;
 IF op NOT IN ('assess-overview','assess-settings-save','assess-delete','assess-reset') THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted'); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 IF COALESCE(payload->>'crmRole','')<>'hr' THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Only HR can see test results.'); END IF;
 SELECT id INTO aid FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF aid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 IF op='assess-overview' THEN RETURN tbs_assess_overview(); END IF;
 IF op='assess-settings-save' THEN
  IF jsonb_typeof(b->'enabled')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  UPDATE tbs_assess_settings SET enabled=(b->>'enabled')::boolean,updated_at=now(),updated_by=tag WHERE singleton;
 ELSE
  uid:=b->>'userId';
  IF NOT EXISTS(SELECT 1 FROM tbs_employees WHERE user_id=uid) THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  IF op='assess-delete' THEN PERFORM tbs_assess_wipe(uid); ELSE DELETE FROM tbs_bigfive_results WHERE user_id=uid; END IF;
 END IF;
 INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(aid,'crm-'||op,left(concat_ws(' · ',NULLIF(b->>'userId',''),NULLIF(b->>'enabled',''),who),300));
 RETURN tbs_assess_overview();
END $$;
COMMIT;
