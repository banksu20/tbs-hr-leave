BEGIN;
DROP TRIGGER IF EXISTS tbs_personal_quota_policy ON leave_quotas;
DO $$
DECLARE d text; n text;
BEGIN
 d:=pg_get_functiondef('tbs_leave_balance_fulltime(text,integer,text,date[],numeric,integer)'::regprocedure);
 n:=replace(d,'THEN CASE WHEN yr>=2026 THEN 3 ELSE q.personal_total END','THEN COALESCE(q.personal_total,3)');
 IF n=d THEN RAISE EXCEPTION 'tbs_leave_balance_fulltime personal allowance not found'; END IF;
 EXECUTE n;
 d:=pg_get_functiondef('tbs_personal_card(text,integer,uuid,uuid,date)'::regprocedure);
 n:=replace(replace(d,'||'' จาก 3 วัน ''||','||'' จาก ''||COALESCE((balance->>''total'')::float8,3)||'' วัน ''||'),'||'' of 3 personal leave days ''||','||'' of ''||COALESCE((balance->>''total'')::float8,3)||'' personal leave days ''||');
 IF n=d THEN RAISE EXCEPTION 'tbs_personal_card text not found'; END IF;
 EXECUTE n;
END $$;
COMMIT;
