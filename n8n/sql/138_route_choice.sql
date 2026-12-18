BEGIN;
ALTER TABLE tbs_trip_legs ADD COLUMN IF NOT EXISTS route_via text CHECK(route_via IS NULL OR length(route_via)<=120);
ALTER TABLE tbs_trip_legs ADD COLUMN IF NOT EXISTS shortest_km numeric(8,2) CHECK(shortest_km IS NULL OR shortest_km>=0);

DO $$ BEGIN
 IF to_regprocedure('tbs_trip_json_before_routes(tbs_trips,boolean)') IS NULL THEN
  ALTER FUNCTION tbs_trip_json(tbs_trips,boolean) RENAME TO tbs_trip_json_before_routes;
 END IF;
 IF to_regprocedure('tbs_travel_employee_before_routes(text,jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_travel_employee(text,jsonb) RENAME TO tbs_travel_employee_before_routes;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_json(t tbs_trips,with_detail boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN jsonb_typeof(j->'legs')='array' THEN jsonb_set(j,'{legs}',(SELECT COALESCE(jsonb_agg(e||jsonb_build_object('via',l.route_via,'shortestKm',l.shortest_km) ORDER BY o),'[]'::jsonb)
   FROM jsonb_array_elements(j->'legs') WITH ORDINALITY x(e,o) LEFT JOIN tbs_trip_legs l ON l.id=(e->>'id')::integer)) ELSE j END
  ||jsonb_build_object('longerRoute',EXISTS(SELECT 1 FROM tbs_trip_legs l WHERE l.trip_id=t.id AND l.shortest_km IS NOT NULL AND l.route_km>l.shortest_km))
 FROM (SELECT tbs_trip_json_before_routes(t,with_detail) j) s;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_route_ok(v jsonb,km numeric) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
 SELECT COALESCE(v IS NULL OR jsonb_typeof(v)='null' OR (jsonb_typeof(v)='object'
  AND (v->'via' IS NULL OR jsonb_typeof(v->'via') IN ('string','null'))
  AND length(COALESCE(v->>'via',''))<=120
  AND jsonb_typeof(v->'shortestKm')='number' AND (v->>'shortestKm')::numeric BETWEEN 0 AND COALESCE(km,0)),false);
$$;

CREATE OR REPLACE FUNCTION tbs_travel_employee(operation text,payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE r jsonb; uid text; trip integer; info jsonb; leg record; i integer:=0; BEGIN
 IF operation NOT IN ('travel-arrive','travel-return','travel-backdate') THEN
  RETURN tbs_travel_employee_before_routes(operation,payload);
 END IF;
 IF operation='travel-backdate' THEN
  IF payload->'legRoutes' IS NOT NULL AND (jsonb_typeof(payload->'legRoutes')<>'array' OR jsonb_typeof(payload->'legs')<>'array'
   OR jsonb_array_length(payload->'legRoutes')<>jsonb_array_length(payload->'legs')
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(payload->'legRoutes') WITH ORDINALITY x(v,o)
    WHERE NOT tbs_travel_route_ok(v,CASE WHEN jsonb_typeof(payload->'legs'->((o-1)::integer))='number' THEN (payload->'legs'->>((o-1)::integer))::numeric END))) THEN
   RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Distance is missing.');
  END IF;
 ELSIF NOT tbs_travel_route_ok(payload->'route',CASE WHEN jsonb_typeof(payload->'km')='number' THEN (payload->>'km')::numeric END) THEN
  RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Location or distance is missing.');
 END IF;
 r:=tbs_travel_employee_before_routes(operation,payload);
 IF NOT COALESCE((r->>'ok')::boolean,false) THEN RETURN r; END IF;
 uid:=tbs_resolve_employee(payload->>'accountId');
 IF operation='travel-backdate' THEN
  IF jsonb_typeof(payload->'legRoutes')<>'array' THEN RETURN r; END IF;
  trip:=(r#>>'{trip,id}')::integer;
  FOR leg IN SELECT id FROM tbs_trip_legs WHERE trip_id=trip ORDER BY id LOOP
   info:=payload->'legRoutes'->i;
   IF jsonb_typeof(info)='object' THEN
    UPDATE tbs_trip_legs SET route_via=NULLIF(left(btrim(COALESCE(info->>'via','')),120),''),shortest_km=round((info->>'shortestKm')::numeric,2) WHERE id=leg.id;
   END IF;
   i:=i+1;
  END LOOP;
 ELSE
  info:=payload->'route';
  IF jsonb_typeof(info)<>'object' THEN RETURN r; END IF;
  UPDATE tbs_trip_legs SET route_via=NULLIF(left(btrim(COALESCE(info->>'via','')),120),''),shortest_km=round((info->>'shortestKm')::numeric,2)
   WHERE id=(SELECT max(id) FROM tbs_trip_legs WHERE trip_id=NULLIF(payload->>'tripId','')::integer);
 END IF;
 RETURN tbs_travel_state(uid);
END $$;
COMMIT;
