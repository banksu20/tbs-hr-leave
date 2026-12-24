BEGIN;
ALTER TABLE tbs_office_shifts ADD COLUMN IF NOT EXISTS edited_by text;
ALTER TABLE tbs_office_shifts ADD COLUMN IF NOT EXISTS edited_at timestamptz;

CREATE OR REPLACE FUNCTION tbs_office_shift_json(x tbs_office_shifts,admin boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('id',x.id,'date',x.work_date,'in',x.in_at,'out',x.out_at,'missedOut',x.missed_out,'edited',x.edited_at IS NOT NULL,
  'workedMin',tbs_office_worked(x.user_id,x.work_date,x.in_at,x.out_at),
  'inPhoto',EXISTS(SELECT 1 FROM tbs_office_photos p WHERE p.shift_id=x.id AND p.kind='in'),
  'outPhoto',EXISTS(SELECT 1 FROM tbs_office_photos p WHERE p.shift_id=x.id AND p.kind='out'))
 ||CASE WHEN admin THEN jsonb_build_object('userId',x.user_id,'employee',tbs_attendance_name(x.user_id),'inIp',host(x.in_ip),'outIp',host(x.out_ip),'editedBy',x.edited_by) ELSE '{}'::jsonb END;
$$;

CREATE OR REPLACE FUNCTION tbs_office_set_out(b jsonb,tag text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE x tbs_office_shifts%ROWTYPE; t text:=btrim(COALESCE(b->>'time','')); o timestamptz; BEGIN
 IF COALESCE(b->>'id','') !~ '^[0-9]{1,9}$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Pick a time.'); END IF;
 SELECT * INTO x FROM tbs_office_shifts WHERE id=(b->>'id')::integer FOR UPDATE;
 IF x.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Clock-in not found.'); END IF;
 IF x.out_at IS NOT NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Already clocked out.'); END IF;
 o:=tbs_office_at(x.work_date,t);
 IF o<=x.in_at OR o>x.in_at+interval '16 hours' OR o>now() THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Clock-out must be after clock-in.'); END IF;
 UPDATE tbs_office_shifts SET out_at=o,missed_out=false,edited_by=left(tag,120),edited_at=now() WHERE id=x.id;
 RETURN jsonb_build_object('ok',true);
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_hr(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; r jsonb; tag text; BEGIN
 IF op IS NULL OR op NOT IN ('office-overview','office-report','office-photo','office-settings-save','office-network-add','office-network-remove','office-person-plan','office-plan-save','office-plan-remove','office-set-out') THEN RETURN tbs_crm_hr_before_office(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm-hr' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','HR is not open in the CRM yet.'); END IF;
 tag:=left('CRM · '||who,120);
 r:=CASE WHEN op IN ('office-plan-save','office-plan-remove') THEN tbs_office_plan_admin(op,b) WHEN op='office-set-out' THEN tbs_office_set_out(b,tag) ELSE tbs_office_admin(op,b,tag) END;
 IF op NOT IN ('office-overview','office-report','office-photo') AND COALESCE((r->>'ok')::boolean,false) THEN
  INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-'||op,left(concat_ws(' · ',NULLIF(b->>'network',''),NULLIF(b->>'id',''),NULLIF(b->>'enabled',''),NULLIF(b->>'userId',''),NULLIF(b->>'plan',''),NULLIF(b->>'code',''),NULLIF(b->>'name',''),NULLIF(b->>'days',''),NULLIF(b->>'time',''),who),300));
 END IF;
 RETURN r;
END $$;
COMMIT;
