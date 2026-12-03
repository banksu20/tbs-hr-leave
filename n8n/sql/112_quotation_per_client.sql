BEGIN;
ALTER TABLE tbs_trip_stops ADD COLUMN IF NOT EXISTS quotation_no text CHECK(length(quotation_no)<=120);
CREATE INDEX IF NOT EXISTS tbs_trip_stops_quotation ON tbs_trip_stops(quotation_no) WHERE quotation_no IS NOT NULL;

CREATE OR REPLACE FUNCTION tbs_quotation_no(v text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN x.m IS NOT NULL THEN 'Q'||x.m[1]||'/'||x.m[2] ELSE NULLIF(left(btrim(COALESCE(v,'')),120),'') END
 FROM (SELECT COALESCE(regexp_match(c,'^Q(20[0-9]{2})[/-]{0,1}([0-9]{4,6})$'),regexp_match(c,'^(20[0-9]{2})/([0-9]{4,6})$')) m
  FROM (SELECT upper(regexp_replace(COALESCE(v,''),'\s','','g')) c) y) x;
$$;

UPDATE tbs_trip_stops s SET quotation_no=tbs_quotation_no(t.deal_ref) FROM tbs_trips t
 WHERE t.id=s.trip_id AND s.seq=1 AND s.quotation_no IS NULL AND COALESCE(btrim(t.deal_ref),'')<>'';

CREATE OR REPLACE FUNCTION tbs_trip_stop_client() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 NEW.client_name:=regexp_replace(btrim(NEW.client_name),'\s+',' ','g');
 NEW.quotation_no:=tbs_quotation_no(COALESCE(NEW.quotation_no,NULLIF(current_setting('tbs.stop_quotation',true),''),
  CASE WHEN NEW.seq=1 THEN (SELECT deal_ref FROM tbs_trips WHERE id=NEW.trip_id) END));
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tbs_trip_stop_client ON tbs_trip_stops;
CREATE TRIGGER tbs_trip_stop_client BEFORE INSERT ON tbs_trip_stops FOR EACH ROW EXECUTE FUNCTION tbs_trip_stop_client();

CREATE OR REPLACE FUNCTION tbs_trip_stop_refs() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE refs text; BEGIN
 SELECT left(string_agg(q,', ' ORDER BY n),120) INTO refs FROM (SELECT quotation_no q,min(seq) n FROM tbs_trip_stops WHERE trip_id=NEW.trip_id AND quotation_no IS NOT NULL GROUP BY quotation_no) x;
 UPDATE tbs_trips SET deal_ref=refs WHERE id=NEW.trip_id AND refs IS NOT NULL AND deal_ref IS DISTINCT FROM refs;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS tbs_trip_stop_refs ON tbs_trip_stops;
CREATE TRIGGER tbs_trip_stop_refs AFTER INSERT OR UPDATE OF quotation_no ON tbs_trip_stops FOR EACH ROW EXECUTE FUNCTION tbs_trip_stop_refs();

DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_quotation(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_quotation;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; BEGIN
 IF operation<>'travel-add-stop' THEN RETURN tbs_travel_employee_before_quotation(operation,payload); END IF;
 PERFORM set_config('tbs.stop_quotation',left(btrim(COALESCE(payload->>'dealRef','')),120),true);
 r:=tbs_travel_employee_before_quotation(operation,payload);
 PERFORM set_config('tbs.stop_quotation','',true);
 RETURN r;
END $$;
COMMIT;
