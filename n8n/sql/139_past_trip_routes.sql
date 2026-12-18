BEGIN;
DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_backdate(text,jsonb)') IS NULL THEN
  RAISE EXCEPTION 'Apply 137_backdated_trips.sql first';
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_past_routes(text,jsonb)') IS NULL
  AND position('legRoutes' IN pg_get_functiondef('tbs_travel_employee(text,jsonb)'::regprocedure))=0 THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_past_routes;
 END IF;
END $$;

DO $$ BEGIN
 IF to_regprocedure('tbs_travel_employee_before_past_routes(text,jsonb)') IS NOT NULL THEN
  EXECUTE $f$
CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $b$
DECLARE r jsonb; trip integer; info jsonb; leg record; i integer:=0; BEGIN
 IF operation<>'travel-backdate' THEN RETURN tbs_travel_employee_before_past_routes(operation,payload); END IF;
 IF payload->'legRoutes' IS NOT NULL AND (jsonb_typeof(payload->'legRoutes')<>'array' OR jsonb_typeof(payload->'legs')<>'array'
  OR jsonb_array_length(payload->'legRoutes')<>jsonb_array_length(payload->'legs')
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(payload->'legRoutes') WITH ORDINALITY x(v,o)
   WHERE NOT tbs_travel_route_ok(v,CASE WHEN jsonb_typeof(payload->'legs'->((o-1)::integer))='number' THEN (payload->'legs'->>((o-1)::integer))::numeric END))) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Distance is missing.');
 END IF;
 r:=tbs_travel_employee_before_past_routes(operation,payload);
 IF NOT COALESCE((r->>'ok')::boolean,false) OR jsonb_typeof(payload->'legRoutes')<>'array' THEN RETURN r; END IF;
 trip:=(r#>>'{trip,id}')::integer;
 IF EXISTS(SELECT 1 FROM tbs_trip_legs WHERE trip_id=trip AND shortest_km IS NOT NULL) THEN RETURN r; END IF;
 FOR leg IN SELECT id FROM tbs_trip_legs WHERE trip_id=trip ORDER BY id LOOP
  info:=payload->'legRoutes'->i;
  IF jsonb_typeof(info)='object' THEN
   UPDATE tbs_trip_legs SET route_via=NULLIF(left(btrim(COALESCE(info->>'via','')),120),''),shortest_km=round((info->>'shortestKm')::numeric,2) WHERE id=leg.id;
  END IF;
  i:=i+1;
 END LOOP;
 RETURN tbs_travel_state(tbs_resolve_employee(payload->>'accountId'));
END $b$;
  $f$;
 END IF;
END $$;
COMMIT;
