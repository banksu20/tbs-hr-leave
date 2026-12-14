BEGIN;
DO $$
DECLARE d text; n text;
BEGIN
 d:=pg_get_functiondef('tbs_travel_form_default(text,date)'::regprocedure);
 IF position('''FM999990.0''' IN d)>0 THEN
  n:=replace(d,'''FM999990.0''','''FM999990.00''');
  EXECUTE n;
 ELSIF position('''FM999990.00''' IN d)=0 THEN
  RAISE EXCEPTION 'tbs_travel_form_default km format not found';
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_leg_exact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE t tbs_trips%ROWTYPE; k numeric; a numeric; BEGIN
 SELECT * INTO t FROM tbs_trips WHERE id=NEW.trip_id;
 IF t.mode IN ('car','motorcycle') THEN
  SELECT COALESCE(sum(km),0),COALESCE(sum(amount),0) INTO k,a FROM tbs_trip_legs WHERE trip_id=NEW.trip_id;
  NEW.amount:=GREATEST(round((k+NEW.km)*t.rate,2)-a,0);
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tbs_trip_leg_exact ON tbs_trip_legs;
CREATE TRIGGER tbs_trip_leg_exact BEFORE INSERT ON tbs_trip_legs FOR EACH ROW EXECUTE FUNCTION tbs_trip_leg_exact();
COMMIT;
