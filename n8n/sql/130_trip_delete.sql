BEGIN;
CREATE TABLE IF NOT EXISTS tbs_trips_removed(
 id serial PRIMARY KEY,
 trip_id integer NOT NULL,
 user_id text NOT NULL,
 trip_date date NOT NULL,
 status text NOT NULL,
 total numeric(12,2),
 snapshot jsonb NOT NULL,
 removed_by text NOT NULL,
 removed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tbs_trips_removed_trip ON tbs_trips_removed(trip_id);

DO $$ BEGIN
 IF to_regprocedure('tbs_crm_accounting_before_delete(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_crm_accounting(jsonb) RENAME TO tbs_crm_accounting_before_delete;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_crm_accounting(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); who text:=left(btrim(COALESCE(payload->>'crmUser','')),80);
 a tbs_dashboard_accounts%ROWTYPE; t tbs_trips%ROWTYPE; tid integer; d jsonb; tag text; BEGIN
 IF op IS DISTINCT FROM 'travel-trip-delete' THEN RETURN tbs_crm_accounting_before_delete(payload); END IF;
 IF jsonb_typeof(b)<>'object' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Bad request.'); END IF;
 IF who='' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Missing CRM user.'); END IF;
 SELECT * INTO a FROM tbs_dashboard_accounts WHERE username='crm' AND active;
 IF a.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',503,'error','Travel claims are not open in the CRM yet.'); END IF;
 tid:=CASE WHEN COALESCE(b->>'id','') ~ '^\d{1,9}$' THEN (b->>'id')::integer END;
 IF tid IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the trip.'); END IF;
 SELECT * INTO t FROM tbs_trips WHERE id=tid FOR UPDATE;
 IF t.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','This trip is already gone.'); END IF;
 tag:=left('CRM · '||who,120);
 d:=tbs_crm_accounting_before_delete(jsonb_build_object('operation','travel-trip','body',jsonb_build_object('id',tid),'crmUser',who));
 INSERT INTO tbs_trips_removed(trip_id,user_id,trip_date,status,total,snapshot,removed_by)
 VALUES(t.id,t.user_id,t.trip_date,t.status,NULLIF(d#>>'{trip,total}','')::numeric,
  jsonb_build_object('trip',to_jsonb(t),'detail',d->'trip',
   'stops',COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.seq) FROM tbs_trip_stops s WHERE s.trip_id=t.id),'[]'::jsonb),
   'points',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM tbs_trip_points p WHERE p.trip_id=t.id),'[]'::jsonb),
   'legs',COALESCE((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.id) FROM tbs_trip_legs l WHERE l.trip_id=t.id),'[]'::jsonb),
   'form',(SELECT to_jsonb(f) FROM tbs_travel_trip_forms f WHERE f.trip_id=t.id)),tag);
 DELETE FROM tbs_trips WHERE id=t.id;
 INSERT INTO tbs_dashboard_account_audit(actor_id,action,target) VALUES(a.id,'crm-travel-trip-delete',
  left(concat_ws(' · ',t.id::text,t.user_id,t.trip_date::text,t.status,who),300));
 RETURN jsonb_build_object('ok',true,'deleted',t.id);
END $$;
COMMIT;
