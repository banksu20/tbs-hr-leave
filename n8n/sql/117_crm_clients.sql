BEGIN;
DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_crm(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_crm;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE e tbs_employees%ROWTYPE; BEGIN
 IF operation<>'travel-crm-who' THEN RETURN tbs_travel_employee_before_crm(operation,payload); END IF;
 SELECT * INTO e FROM tbs_employees WHERE user_id=payload->>'accountId' AND COALESCE(status,'active')='active';
 IF e.user_id IS NULL OR NOT tbs_travel_eligible(e.user_id) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',403,'error','Travel claims are not turned on for you.');
 END IF;
 RETURN jsonb_build_object('ok',true,'email',COALESCE(e.work_email,''),'name',btrim(concat_ws(' ',e.first_name,e.last_name)),'nickname',COALESCE(e.nickname,''));
END $$;
COMMIT;
