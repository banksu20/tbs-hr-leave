BEGIN;
CREATE OR REPLACE FUNCTION tbs_office_plan_days(d jsonb) RETURNS jsonb LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE k text; v jsonb; out jsonb:='{}'::jsonb; BEGIN
 IF d IS NULL OR jsonb_typeof(d)<>'object' THEN RETURN NULL; END IF;
 FOR k,v IN SELECT * FROM jsonb_each(d) LOOP
  IF k NOT IN ('1','2','3','4','5','6','7') OR jsonb_typeof(v)<>'array' OR jsonb_array_length(v)<>2 THEN RETURN NULL; END IF;
  IF COALESCE(v->>0,'')!~'^([01]\d|2[0-3]):[0-5]\d$' OR COALESCE(v->>1,'')!~'^([01]\d|2[0-3]):[0-5]\d$' OR (v->>1)<=(v->>0) THEN RETURN NULL; END IF;
  out:=out||jsonb_build_object(k,jsonb_build_array(v->>0,v->>1));
 END LOOP;
 IF out='{}'::jsonb THEN RETURN NULL; END IF;
 RETURN out;
END $$;

CREATE OR REPLACE FUNCTION tbs_office_plan_admin(op text,b jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE pcode text:=NULLIF(btrim(COALESCE(b->>'code','')),''); nm text:=left(btrim(COALESCE(b->>'name','')),40); pdays jsonb; BEGIN
 IF op='office-plan-save' THEN
  IF nm='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Give the shift a name.'); END IF;
  pdays:=tbs_office_plan_days(b->'days');
  IF pdays IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the times. Each day needs a start before its end.'); END IF;
  IF EXISTS(SELECT 1 FROM tbs_office_plans WHERE lower(name)=lower(nm) AND tbs_office_plans.code IS DISTINCT FROM pcode) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','A shift with that name already exists.'); END IF;
  IF pcode IS NULL THEN
   pcode:=left(regexp_replace(regexp_replace(lower(nm),'[^a-z0-9]+','-','g'),'(^-+|-+$)','','g'),24);
   IF pcode!~'^[a-z]' THEN pcode:='shift-'||pcode; END IF;
   pcode:=left(rtrim(pcode,'-'),24);
   WHILE EXISTS(SELECT 1 FROM tbs_office_plans p WHERE p.code=pcode) LOOP pcode:=left(pcode,20)||'-'||(floor(random()*900)+100)::int; END LOOP;
   INSERT INTO tbs_office_plans(code,name,days) VALUES(pcode,nm,pdays);
  ELSE
   UPDATE tbs_office_plans p SET name=nm,days=pdays WHERE p.code=pcode;
   IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Shift not found.'); END IF;
  END IF;
 ELSIF op='office-plan-remove' THEN
  IF pcode='standard' THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Standard is the default shift and can’t be deleted.'); END IF;
  IF EXISTS(SELECT 1 FROM tbs_office_people p WHERE p.plan=pcode) THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Move everyone off this shift first.'); END IF;
  DELETE FROM tbs_office_plans p WHERE p.code=pcode;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Shift not found.'); END IF;
 ELSE
  RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown office operation.');
 END IF;
 RETURN tbs_office_overview(b);
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; r jsonb; tag text; BEGIN
 IF op IS NULL OR op NOT IN ('office-overview','office-report','office-photo','office-settings-save','office-network-add','office-network-remove','office-person-plan','office-plan-save','office-plan-remove') THEN RETURN tbs_crm_hr_before_office(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 r:=CASE WHEN op IN ('office-plan-save','office-plan-remove') THEN tbs_office_plan_admin(op,b) ELSE tbs_office_admin(op,b,tag) END;
 IF op NOT IN ('office-overview','office-report','office-photo') AND COALESCE((r->>'ok')::boolean,false) THEN
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op,left(concat_ws(' · ',NULLIF(b->>'network',''),NULLIF(b->>'id',''),NULLIF(b->>'enabled',''),NULLIF(b->>'userId',''),NULLIF(b->>'plan',''),NULLIF(b->>'code',''),NULLIF(b->>'name',''),NULLIF(b->>'days',''),who),300));
 END IF;
 RETURN r;
END $$;
COMMIT;
