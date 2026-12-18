BEGIN;
ALTER TABLE tbs_trip_stops ADD COLUMN IF NOT EXISTS plan_km numeric(8,2) CHECK(plan_km IS NULL OR plan_km BETWEEN 0 AND 2000);
ALTER TABLE tbs_trip_stops ADD COLUMN IF NOT EXISTS plan_via text CHECK(plan_via IS NULL OR length(plan_via)<=120);
ALTER TABLE tbs_trip_stops ADD COLUMN IF NOT EXISTS plan_shortest_km numeric(8,2) CHECK(plan_shortest_km IS NULL OR plan_shortest_km>=0);

DO $$ BEGIN
 IF to_regprocedure('tbs_trip_json_before_plan(tbs_trips,boolean)') IS NULL THEN
  ALTER FUNCTION tbs_trip_json(tbs_trips,boolean) RENAME TO tbs_trip_json_before_plan;
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_plan(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_plan;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_json(t tbs_trips,with_detail boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN jsonb_typeof(j->'stops')='array' THEN jsonb_set(j,'{stops}',(SELECT COALESCE(jsonb_agg(e||jsonb_build_object('planKm',s.plan_km,'planVia',s.plan_via,'planShortestKm',s.plan_shortest_km) ORDER BY o),'[]'::jsonb)
   FROM jsonb_array_elements(j->'stops') WITH ORDINALITY x(e,o) LEFT JOIN tbs_trip_stops s ON s.id=(e->>'id')::integer)) ELSE j END
 FROM (SELECT tbs_trip_json_before_plan(t,with_detail) j) x;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; uid text; v jsonb:=payload->'route'; st integer; BEGIN
 IF operation NOT IN ('travel-start','travel-add-stop') THEN RETURN tbs_travel_employee_before_plan(operation,payload); END IF;
 IF v IS NOT NULL AND jsonb_typeof(v)<>'null' AND NOT (jsonb_typeof(v)='object' AND jsonb_typeof(v->'km')='number'
  AND (v->>'km')::numeric BETWEEN 0 AND 2000 AND tbs_travel_route_ok(v,(v->>'km')::numeric)) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose the route again.');
 END IF;
 r:=tbs_travel_employee_before_plan(operation,payload);
 IF NOT COALESCE((r->>'ok')::boolean,false) OR jsonb_typeof(v) IS DISTINCT FROM 'object' THEN RETURN r; END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 SELECT max(s.id) INTO st FROM tbs_trip_stops s JOIN tbs_trips t ON t.id=s.trip_id
  WHERE t.user_id=uid AND t.status='open' AND NOT EXISTS(SELECT 1 FROM tbs_trip_points p WHERE p.stop_id=s.id)
   AND (operation='travel-start' OR t.id=NULLIF(payload->>'tripId','')::integer);
 IF st IS NULL THEN RETURN r; END IF;
 UPDATE tbs_trip_stops SET plan_km=round((v->>'km')::numeric,2),plan_via=NULLIF(left(btrim(COALESCE(v->>'via','')),120),''),plan_shortest_km=round((v->>'shortestKm')::numeric,2) WHERE id=st;
 RETURN tbs_travel_state(uid);
END $$;
COMMIT;
