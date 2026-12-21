BEGIN;
CREATE OR REPLACE FUNCTION tbs_annual_entitlement(started date,yr integer) RETURNS numeric LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN started IS NULL THEN NULL
  WHEN (started+interval '3 months')::date<=make_date(yr,1,1) THEN 12+GREATEST(0,yr-extract(year FROM started)::integer-3)
  ELSE round(GREATEST(0,make_date(yr+1,1,1)-(started+interval '3 months')::date)/365.0*24)/2 END;
$$;
CREATE OR REPLACE FUNCTION tbs_annual_note(started date,yr integer) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN started IS NULL THEN ''
  WHEN tbs_annual_entitlement(started,yr)=13 THEN '1 extra day for time served'
  WHEN tbs_annual_entitlement(started,yr)>13 THEN (tbs_annual_entitlement(started,yr)-12)::integer||' extra days for time served'
  WHEN tbs_annual_entitlement(started,yr)<12 THEN 'Part year after 3 months' ELSE '' END;
$$;
CREATE OR REPLACE FUNCTION tbs_rollover_before_policy(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE reconcile boolean; yr integer; fingerprint text; saved_count integer; field text; quota_value numeric; expiry date; rows jsonb; token text; override_row jsonb; employee_row jsonb; amount numeric; employee_expiry date;
BEGIN
  reconcile := COALESCE((payload->>'reconcile')::boolean,false);
  yr := (payload->>'sourceYear')::integer;
  expiry := (payload->>'expiresOn')::date;
  IF yr IS NULL OR yr NOT BETWEEN 2000 AND 2099
    OR expiry IS NULL OR extract(year FROM expiry)<>yr+1 OR payload->>'action' IS NULL OR payload->>'action' NOT IN ('preview','apply') THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a source year and expiry within the next year.');
  END IF;
  IF payload->>'action'='apply' THEN
    LOCK TABLE tbs_employees, leave_requests, leave_quotas IN SHARE ROW EXCLUSIVE MODE;
  END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(p) ORDER BY p."userId"),'[]'::jsonb) INTO rows FROM (
    SELECT e.user_id AS "userId",concat_ws(' ',e.first_name,e.last_name) AS name,
      e.nickname,e.tbs_id AS "empNo",
      balance.unused AS "unusedAnnual",
      LEAST(2,balance.unused) AS "suggestedCarryover",
      to_char(e.start_date,'YYYY-MM-DD') AS "startDate",
      COALESCE(q.annual_total,0)+COALESCE(q.carried_over,0) AS "sourceAnnual", COALESCE(q.carried_over,0) AS "sourceCarried",
      CASE WHEN reconcile THEN COALESCE(next_q.note,'') ELSE tbs_annual_note(rule.started,yr+1) END AS note,
      CASE WHEN reconcile THEN next_q.annual_total ELSE COALESCE(tbs_annual_entitlement(rule.started,yr+1),q.annual_total) END AS "annualTotal",
      CASE WHEN yr+1>=2026 THEN 30 WHEN reconcile THEN next_q.sick_total ELSE q.sick_total END AS "sickTotal",
      CASE WHEN reconcile THEN next_q.personal_total ELSE q.personal_total END AS "personalTotal",
      CASE WHEN reconcile AND next_q.carried_over IS DISTINCT FROM LEAST(2,next_q.rollover_source_unused)
        THEN LEAST(balance.unused,GREATEST(0,COALESCE(next_q.carried_over,0)+balance.unused-next_q.rollover_source_unused))
        ELSE LEAST(2,balance.unused) END AS "carriedOver",
      next_q.carried_over AS "previousCarryover",
      CASE WHEN reconcile THEN next_q.carryover_expires_on ELSE expiry END AS "expiresOn",
      CASE WHEN q.user_id IS NULL OR q.annual_total IS NULL OR q.personal_total IS NULL THEN 'Missing source quota — skipped'
        WHEN reconcile AND (next_q.rollover_source_year IS DISTINCT FROM yr OR next_q.rollover_source_unused IS NULL) THEN 'No tracked rollover — skipped'
        WHEN reconcile AND next_q.rollover_source_unused=balance.unused THEN 'Up to date — skipped'
        WHEN NOT reconcile AND next_q.user_id IS NOT NULL THEN 'Existing next-year quota — skipped'
        ELSE 'Ready' END AS status
    FROM tbs_employees e LEFT JOIN leave_quotas q ON q.user_id=e.user_id AND q.year=yr
    LEFT JOIN leave_quotas next_q ON next_q.user_id=e.user_id AND next_q.year=yr+1
    CROSS JOIN LATERAL tbs_quota_usage(e.user_id,yr,make_date(yr,12,31)) u
    CROSS JOIN LATERAL (SELECT tbs_rollover_unused(e.user_id,yr) AS unused) balance
    CROSS JOIN LATERAL (SELECT CASE WHEN NOT tbs_leave_unlimited(e.user_id) THEN e.start_date::date END AS started) rule
    WHERE e.status='active' AND e.employment_type='employee'
  ) p;
  IF payload ? 'overrides' AND (jsonb_typeof(payload->'overrides') IS DISTINCT FROM 'array') THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Employee adjustments must be an array');
  END IF;
  IF jsonb_array_length(COALESCE(payload->'overrides','[]'::jsonb))>500 OR
    (SELECT count(*)<>count(DISTINCT value->>'userId') FROM jsonb_array_elements(COALESCE(payload->'overrides','[]'::jsonb))) THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Invalid or duplicate employee adjustments');
  END IF;
  FOR override_row IN SELECT value FROM jsonb_array_elements(COALESCE(payload->'overrides','[]'::jsonb)) LOOP
    SELECT value INTO employee_row FROM jsonb_array_elements(rows) WHERE value->>'userId'=override_row->>'userId';
    amount:=(override_row->>'carriedOver')::numeric;
    employee_expiry:=(override_row->>'expiresOn')::date;
    IF employee_row IS NULL OR employee_row->>'status'<>'Ready' OR amount IS NULL OR amount<0 OR amount>365
      OR amount*4<>trunc(amount*4) OR amount>(employee_row->>'unusedAnnual')::numeric
      OR (employee_expiry IS NULL AND NOT reconcile) OR extract(year FROM employee_expiry)<>yr+1
      OR jsonb_typeof(override_row->'note') IS DISTINCT FROM 'string' OR length(override_row->>'note')>1000
 THEN
      RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Adjust ready employees only. Carryover cannot exceed unused annual leave; expiry must be in the next year.');
    END IF;
    FOREACH field IN ARRAY ARRAY['annualTotal','sickTotal','personalTotal'] LOOP
      IF override_row ? field AND NOT reconcile THEN
        quota_value := CASE WHEN field='sickTotal' AND yr+1>=2026 THEN 30 ELSE (override_row->>field)::numeric END;
        IF (quota_value IS NULL AND field<>'sickTotal') OR quota_value<0 OR quota_value>365 OR quota_value*4<>trunc(quota_value*4) THEN
          RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Allowances must be 0–365 in quarter days; only sick leave can be unlimited.');
        END IF;
        employee_row := employee_row || jsonb_build_object(field,quota_value);
      END IF;
    END LOOP;
    SELECT jsonb_agg(CASE WHEN value->>'userId'=override_row->>'userId' THEN employee_row||jsonb_build_object('carriedOver',amount,'expiresOn',employee_expiry,'note',trim(override_row->>'note')) ELSE value END ORDER BY value->>'userId') INTO rows FROM jsonb_array_elements(rows);
  END LOOP;
  SELECT md5(COALESCE((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.user_id,q.year)::text FROM leave_quotas q WHERE year IN (yr,yr+1)),'[]') ||
    COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.id)::text FROM leave_requests r),'[]')) INTO fingerprint;
  token := md5(rows::text || yr::text || expiry::text || reconcile::text || fingerprint);
  IF payload->>'action'='apply' THEN
    IF payload->>'token' IS DISTINCT FROM token THEN
      RETURN jsonb_build_object('ok',false,'statusCode',409,'error','Allowances or leave changed since review. Refresh and review again before applying.');
    END IF;
    PERFORM set_config('app.tbs_action','rollover',true);
    PERFORM set_config('app.tbs_channel','dashboard',true);
    IF reconcile THEN
      UPDATE leave_quotas q SET carried_over=(r.value->>'carriedOver')::numeric,
        carryover_expires_on=(r.value->>'expiresOn')::date,note=r.value->>'note',
        rollover_source_unused=(r.value->>'unusedAnnual')::numeric,updated_at=now()
      FROM jsonb_array_elements(rows) r(value)
      WHERE r.value->>'status'='Ready' AND q.user_id=r.value->>'userId' AND q.year=yr+1;
      GET DIAGNOSTICS saved_count = ROW_COUNT;
    ELSE
    INSERT INTO leave_quotas(user_id,year,annual_total,sick_total,personal_total,carried_over,carryover_expires_on,note,updated_at,rollover_source_year,rollover_source_unused)
      SELECT value->>'userId',yr+1,(value->>'annualTotal')::numeric,(value->>'sickTotal')::numeric,
        (value->>'personalTotal')::numeric,(value->>'carriedOver')::numeric,(value->>'expiresOn')::date,value->>'note',now(),yr,(value->>'unusedAnnual')::numeric
      FROM jsonb_array_elements(rows) WHERE value->>'status'='Ready';
    GET DIAGNOSTICS saved_count = ROW_COUNT;
    END IF;

    RETURN jsonb_build_object('ok',true,'saved',saved_count,'targetYear',yr+1);
  END IF;
  RETURN jsonb_build_object('ok',true,'rows',rows,'token',token,'targetYear',yr+1);
EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow OR numeric_value_out_of_range THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Invalid rollover settings');
END;
$$;
COMMIT;
