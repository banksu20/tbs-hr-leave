BEGIN;
ALTER TABLE tbs_trip_stops ALTER COLUMN lat DROP NOT NULL;
ALTER TABLE tbs_trip_stops ALTER COLUMN lng DROP NOT NULL;

DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_no_place(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_no_place;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; uid text; m text; st integer; BEGIN
 IF operation NOT IN ('travel-start','travel-add-stop') OR tbs_travel_coord(payload,'destLat','destLng') THEN
  RETURN tbs_travel_employee_before_no_place(operation,payload);
 END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 m:=CASE WHEN operation='travel-start' THEN payload->>'mode'
  ELSE (SELECT mode FROM tbs_trips WHERE id=NULLIF(payload->>'tripId','')::integer AND user_id=uid) END;
 IF m IS NULL THEN RETURN tbs_travel_employee_before_no_place(operation,payload); END IF;
 IF m NOT IN ('grab','taxi') THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose where you are going.'); END IF;
 r:=tbs_travel_employee_before_no_place(operation,payload||jsonb_build_object('destLat',0,'destLng',0,'destLabel',''));
 IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
 SELECT max(s.id) INTO st FROM tbs_trip_stops s JOIN tbs_trips t ON t.id=s.trip_id
  WHERE t.user_id=uid AND t.status='open' AND NOT EXISTS(SELECT 1 FROM tbs_trip_points p WHERE p.stop_id=s.id);
 IF st IS NULL THEN RETURN r; END IF;
 UPDATE tbs_trip_stops SET lat=NULL,lng=NULL,label='' WHERE id=st;
 RETURN tbs_travel_state(uid);
END $$;
COMMIT;
