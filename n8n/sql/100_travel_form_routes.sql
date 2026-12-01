BEGIN;
CREATE OR REPLACE FUNCTION tbs_travel_form_routes(uid text,m date) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',x.id,'date',x.trip_date,'mode',x.mode,'startFrom',x.start_from,
   'km',(SELECT COALESCE(sum(km),0) FROM tbs_trip_legs WHERE trip_id=x.id),
   'amount',(SELECT COALESCE(sum(amount),0) FROM tbs_trip_legs WHERE trip_id=x.id),
   'stops',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',s.id,'seq',s.seq,'clientName',s.client_name,'lat',s.lat,'lng',s.lng) ORDER BY s.seq),'[]'::jsonb) FROM tbs_trip_stops s WHERE s.trip_id=x.id),
   'points',(SELECT COALESCE(jsonb_agg(jsonb_build_object('kind',p.kind,'stopId',p.stop_id,'lat',p.lat,'lng',p.lng) ORDER BY p.id),'[]'::jsonb) FROM tbs_trip_points p WHERE p.trip_id=x.id))
  ORDER BY x.trip_date,x.id),'[]'::jsonb)
 FROM tbs_trips x
 WHERE x.user_id=uid AND x.trip_date>=m AND x.trip_date<(m+interval '1 month')::date AND x.status IN ('submitted','approved','paid')
  AND x.mode NOT IN ('grab','taxi') AND EXISTS(SELECT 1 FROM tbs_trip_points p WHERE p.trip_id=x.id);
$$;
DO $$ BEGIN
 IF to_regprocedure('tbs_dashboard_auth_before_form_routes(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_dashboard_auth(jsonb) RENAME TO tbs_dashboard_auth_before_form_routes;
 END IF;
END $$;
CREATE OR REPLACE FUNCTION tbs_dashboard_auth(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; r jsonb; BEGIN
 r:=tbs_dashboard_auth_before_form_routes(payload);
 IF op IN ('travel-form','travel-form-save','travel-form-reset') AND COALESCE((r->>'ok')::boolean,false) THEN
  r:=r||jsonb_build_object('routes',tbs_travel_form_routes(r->>'userId',tbs_travel_payout_month(r->>'month')));
 END IF;
 RETURN r;
END $$;
COMMIT;
