BEGIN;
DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_past_no_place(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_past_no_place;
 END IF;
 IF to_regprocedure('tbs_trip_flags_before_no_place(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flags(tbs_trips) RENAME TO tbs_trip_flags_before_no_place;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_flags(t tbs_trips) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN t.backdated AND EXISTS(SELECT 1 FROM tbs_trip_stops WHERE trip_id=t.id AND lat IS NULL)
  THEN array_remove(tbs_trip_flags_before_no_place(t),'fare_high') ELSE tbs_trip_flags_before_no_place(t) END;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; s tbs_travel_settings%ROWTYPE; stops jsonb:=payload->'stops'; fixed jsonb:='[]'::jsonb; x jsonb; gaps integer[]:='{}'; i integer:=0; trip integer; BEGIN
 IF operation<>'travel-backdate' OR jsonb_typeof(stops) IS DISTINCT FROM 'array'
  OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(stops) v WHERE jsonb_typeof(v)='object' AND NOT COALESCE(tbs_travel_coord(v,'destLat','destLng'),false)) THEN
  RETURN tbs_travel_employee_before_past_no_place(operation,payload);
 END IF;
 IF COALESCE(payload->>'mode','') NOT IN ('grab','taxi') THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose each client and where you went.');
 END IF;
 SELECT * INTO s FROM tbs_travel_settings WHERE singleton;
 IF s.office_lat IS NULL THEN RETURN tbs_travel_employee_before_past_no_place(operation,payload); END IF;
 FOR x IN SELECT value FROM jsonb_array_elements(stops) LOOP
  i:=i+1;
  IF jsonb_typeof(x)='object' AND NOT COALESCE(tbs_travel_coord(x,'destLat','destLng'),false) THEN
   gaps:=gaps||i;
   x:=x||jsonb_build_object('destLat',s.office_lat,'destLng',s.office_lng,'destLabel','');
  END IF;
  fixed:=fixed||jsonb_build_array(x);
 END LOOP;
 r:=tbs_travel_employee_before_past_no_place(operation,payload||jsonb_build_object('stops',fixed));
 IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
 trip:=(r#>>'{trip,id}')::integer;
 UPDATE tbs_trip_stops SET lat=NULL,lng=NULL,label='' WHERE trip_id=trip AND seq=ANY(gaps);
 RETURN tbs_travel_state(tbs_resolve_employee(payload->>'accountId'));
END $$;
COMMIT;
