BEGIN;
DO $$
DECLARE d text; n text; BEGIN
 d:=pg_get_functiondef('tbs_voice_overview(tbs_dashboard_accounts)'::regprocedure);
 IF position('actor.role IN (''admin'',''hr'',''ceo'')' IN d)=0 THEN
  n:=replace(d,'actor.role IN (''hr'',''ceo'')','actor.role IN (''admin'',''hr'',''ceo'')');
  IF length(n)-length(d)<>16 THEN RAISE EXCEPTION 'tbs_voice_overview anchor not found twice'; END IF;
  EXECUTE n;
 END IF;
END $$;
COMMIT;
