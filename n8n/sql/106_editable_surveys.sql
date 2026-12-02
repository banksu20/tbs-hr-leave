BEGIN;
CREATE TABLE IF NOT EXISTS tbs_survey_edits(
 id serial PRIMARY KEY,
 code text NOT NULL REFERENCES tbs_surveys(code),
 before jsonb NOT NULL,
 after jsonb NOT NULL,
 edited_by text,
 edited_at timestamptz NOT NULL DEFAULT now()
);
DO $$ BEGIN
 IF to_regprocedure('tbs_voice_admin_before_edit(text,jsonb,tbs_dashboard_accounts)') IS NULL THEN
  ALTER FUNCTION tbs_voice_admin(text,jsonb,tbs_dashboard_accounts) RENAME TO tbs_voice_admin_before_edit;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_voice_admin(op text,b jsonb,actor tbs_dashboard_accounts) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE s tbs_surveys%ROWTYPE; before jsonb; q jsonb; f text; BEGIN
 IF op<>'voice-survey-save' THEN RETURN tbs_voice_admin_before_edit(op,b,actor); END IF;
 IF actor.role NOT IN ('admin','ceo','hr') THEN RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Operation not permitted'); END IF;
 SELECT * INTO s FROM tbs_surveys WHERE code=b->>'code' FOR UPDATE;
 IF s.code IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Survey not found.'); END IF;
 IF EXISTS(SELECT 1 FROM tbs_survey_rounds WHERE code=s.code AND closed_at IS NULL) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Close the survey before editing it.'); END IF;
 FOREACH f IN ARRAY ARRAY['titleEn','titleTh','xEn','xTh','yEn','yTh'] LOOP
  IF length(btrim(COALESCE(b->>f,''))) NOT BETWEEN 1 AND 80 THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Fill in every title and scale name.'); END IF;
 END LOOP;
 IF jsonb_typeof(b->'questions')<>'array' OR jsonb_array_length(b->'questions')<>6
  OR (SELECT count(DISTINCT (e->>'axis')||(e->>'n')) FROM jsonb_array_elements(b->'questions') e WHERE e->>'axis' IN ('x','y') AND e->>'n' IN ('1','2','3'))<>6
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(b->'questions') e WHERE length(btrim(COALESCE(e->>'en',''))) NOT BETWEEN 1 AND 300 OR length(btrim(COALESCE(e->>'th',''))) NOT BETWEEN 1 AND 300) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Each survey needs 6 questions in English and Thai.');
 END IF;
 before:=tbs_survey_json(s);
 UPDATE tbs_surveys SET title_en=btrim(b->>'titleEn'),title_th=btrim(b->>'titleTh'),x_en=btrim(b->>'xEn'),x_th=btrim(b->>'xTh'),y_en=btrim(b->>'yEn'),y_th=btrim(b->>'yTh') WHERE code=s.code RETURNING * INTO s;
 FOR q IN SELECT * FROM jsonb_array_elements(b->'questions') LOOP
  INSERT INTO tbs_survey_questions(code,axis,n,text_en,text_th) VALUES(s.code,q->>'axis',(q->>'n')::smallint,btrim(q->>'en'),btrim(q->>'th'))
   ON CONFLICT(code,axis,n) DO UPDATE SET text_en=EXCLUDED.text_en,text_th=EXCLUDED.text_th;
 END LOOP;
 IF tbs_survey_json(s)<>before THEN
  INSERT INTO tbs_survey_edits(code,before,after,edited_by) VALUES(s.code,before,tbs_survey_json(s),actor.username);
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(actor.id,'voice-survey-edit',s.code);
 END IF;
 RETURN tbs_voice_overview(actor);
END $$;
COMMIT;
