BEGIN;
ALTER TABLE tbs_travel_settings ADD COLUMN IF NOT EXISTS checkin_reminder boolean NOT NULL DEFAULT false;
ALTER TABLE tbs_trips ADD COLUMN IF NOT EXISTS checkin_reminded_at timestamptz;

DO $$ BEGIN
 IF to_regprocedure('tbs_trip_flags_before_checkin(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flags(tbs_trips) RENAME TO tbs_trip_flags_before_checkin;
 END IF;
 IF to_regprocedure('tbs_trip_flag_text_before_checkin(text)') IS NULL THEN
  ALTER FUNCTION tbs_trip_flag_text(text) RENAME TO tbs_trip_flag_text_before_checkin;
 END IF;
 IF to_regprocedure('tbs_claim_line_batch_before_checkin(text)') IS NULL THEN
  ALTER FUNCTION tbs_claim_line_batch(text) RENAME TO tbs_claim_line_batch_before_checkin;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_flags(t tbs_trips) RETURNS text[] LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM tbs_trip_points p WHERE p.trip_id=t.id AND p.manual_reason IS NOT NULL AND p.accuracy_m IS NULL) THEN f ELSE array_remove(f,'gps_manual') END
  ||CASE WHEN EXISTS(SELECT 1 FROM tbs_trip_receipts r WHERE r.trip_id=t.id AND r.read_amount IS NOT NULL AND r.read_amount<>r.amount) THEN ARRAY['receipt_amount'] ELSE '{}'::text[] END
 FROM (SELECT tbs_trip_flags_before_checkin(t) f) x;
$$;
CREATE OR REPLACE FUNCTION tbs_trip_flag_text(f text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE f WHEN 'receipt_amount' THEN 'ยอดไม่ตรงกับรูป / Amount differs from the photo' ELSE tbs_trip_flag_text_before_checkin(f) END;
$$;

CREATE OR REPLACE FUNCTION tbs_travel_checkin_reminder(ts timestamptz DEFAULT now()) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE here timestamp:=ts AT TIME ZONE 'Asia/Bangkok'; t record; n integer:=0; BEGIN
 IF NOT COALESCE((SELECT checkin_reminder FROM tbs_travel_settings WHERE singleton),false) OR here::time<'08:00' OR here::time>='21:00' THEN RETURN 0; END IF;
 FOR t IN SELECT x.id,x.user_id FROM tbs_trips x
  WHERE x.status='open' AND NOT x.backdated AND x.reopened_at IS NULL AND x.checkin_reminded_at IS NULL
   AND x.trip_date=here::date AND x.trip_date+x.appointment_at+interval '1 hour'<=here
   AND (SELECT min(p.recorded_at) FROM tbs_trip_points p WHERE p.trip_id=x.id)<=ts-interval '30 minutes'
   AND NOT EXISTS(SELECT 1 FROM tbs_trip_points p WHERE p.trip_id=x.id AND p.kind='arrive')
  ORDER BY x.id FOR UPDATE OF x SKIP LOCKED LOOP
  UPDATE tbs_trips SET checkin_reminded_at=ts WHERE id=t.id;
  PERFORM tbs_trip_line_text(t.user_id,'ถึงลูกค้าแล้วหรือยัง? กด "ถึงแล้ว" เพื่อเบิกค่าเดินทาง / At the client? Tap "I''ve arrived" to claim this trip.'
   ||E'\n'||tbs_trip_place(t.id)||E'\n'||'https://liff.line.me/2008617589-89gR1Y3Y/travel');
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;

CREATE OR REPLACE FUNCTION tbs_claim_line_batch(channel text) RETURNS SETOF tbs_sync_jobs LANGUAGE plpgsql AS $$
BEGIN
 IF channel='line' AND pg_try_advisory_xact_lock(hashtext('tbs_travel_checkin_reminder')) THEN
  BEGIN
   PERFORM tbs_travel_checkin_reminder();
  EXCEPTION WHEN OTHERS THEN
   RAISE WARNING 'Travel check-in reminder skipped: %',SQLERRM;
  END;
 END IF;
 RETURN QUERY SELECT * FROM tbs_claim_line_batch_before_checkin(channel);
END $$;
COMMIT;
