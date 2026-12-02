BEGIN;
DO $$
DECLARE d text; n text;
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO d FROM pg_proc p WHERE p.proname='tbs_trip_notice' AND p.prokind='f';
 n:=replace(d,'รอหัวหน้าตรวจ / Waiting for review','รอฝ่ายบัญชีตรวจ / Waiting for accounting');
 IF n=d THEN RAISE EXCEPTION 'tbs_trip_notice review text not found'; END IF;
 EXECUTE n;
END $$;
COMMIT;
