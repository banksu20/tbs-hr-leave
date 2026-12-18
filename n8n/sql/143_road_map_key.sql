BEGIN;
ALTER TABLE tbs_travel_settings ADD COLUMN IF NOT EXISTS map_key text CHECK(map_key IS NULL OR map_key ~ '^[A-Za-z0-9_-]{20,100}$');

DO $$ BEGIN
 IF to_regprocedure('tbs_travel_state_before_map_key(text)') IS NULL THEN
  ALTER FUNCTION tbs_travel_state(text) RENAME TO tbs_travel_state_before_map_key;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_state(uid text) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN jsonb_typeof(r->'settings')='object' AND k IS NOT NULL
  THEN jsonb_set(r,'{settings,mapKey}',to_jsonb(k)) ELSE r END
 FROM (SELECT tbs_travel_state_before_map_key(uid) r,(SELECT map_key FROM tbs_travel_settings WHERE singleton) k) x;
$$;
COMMIT;
