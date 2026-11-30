BEGIN;
DO $$ DECLARE f oid; n integer:=0;
 old_rule text:='IF r.id IS DISTINCT FROM (SELECT latest.id';
 new_rule text:='IF false AND r.id IS DISTINCT FROM (SELECT latest.id';
BEGIN
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace WHERE s.nspname=current_schema() AND p.proname LIKE 'tbs_cancellation%' AND position(old_rule IN p.prosrc)>0 AND position(new_rule IN p.prosrc)=0 LOOP
  EXECUTE replace(pg_get_functiondef(f),old_rule,new_rule);
  n:=n+1;
 END LOOP;
 IF n=0 AND NOT EXISTS(SELECT 1 FROM pg_proc WHERE proname LIKE 'tbs_cancellation%' AND position(new_rule IN prosrc)>0) THEN
  RAISE EXCEPTION 'cancellation rule changed; latest-only check not removed';
 END IF;
END $$;
COMMIT;
