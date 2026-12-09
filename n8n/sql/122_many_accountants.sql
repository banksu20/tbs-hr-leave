BEGIN;
ALTER TABLE tbs_travel_settings ADD COLUMN IF NOT EXISTS payout_notify_users text[] NOT NULL DEFAULT '{}';
UPDATE tbs_travel_settings SET payout_notify_users=ARRAY[payout_notify_user] WHERE payout_notify_user IS NOT NULL AND payout_notify_users='{}';
ALTER TABLE tbs_travel_settings DROP CONSTRAINT IF EXISTS tbs_travel_settings_accounting_email_check;
ALTER TABLE tbs_travel_settings DROP CONSTRAINT IF EXISTS tbs_travel_settings_accounting_emails_check;
ALTER TABLE tbs_travel_settings ADD CONSTRAINT tbs_travel_settings_accounting_emails_check
 CHECK(accounting_email IS NULL OR (length(accounting_email)<=1000 AND accounting_email ~ '^[^@\s,]+@[^@\s,]+\.[^@\s,]+(,[^@\s,]+@[^@\s,]+\.[^@\s,]+)*$'));

CREATE OR REPLACE FUNCTION tbs_mask_email(v text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT string_agg(left(btrim(x),1)||'•••'||substring(btrim(x) from '@.*$'),', ' ORDER BY n)
 FROM unnest(string_to_array(v,',')) WITH ORDINALITY u(x,n) WHERE btrim(x) ~ '^[^@\s]+@[^@\s]+$';
$$;

CREATE OR REPLACE FUNCTION tbs_split_email_job() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE l text[]; x text; BEGIN
 IF NEW.kind<>'email' OR position(',' IN COALESCE(NEW.payload->>'to',''))=0 THEN RETURN NEW; END IF;
 l:=ARRAY(SELECT btrim(y) FROM unnest(string_to_array(NEW.payload->>'to',',')) WITH ORDINALITY u(y,n) WHERE btrim(y)<>'' ORDER BY n);
 IF cardinality(l)=0 THEN RETURN NEW; END IF;
 NEW.payload:=jsonb_set(NEW.payload,'{to}',to_jsonb(l[1]));
 FOREACH x IN ARRAY l[2:] LOOP
  INSERT INTO tbs_sync_jobs(kind,user_id,year,payload) VALUES(NEW.kind,NEW.user_id,NEW.year,jsonb_set(NEW.payload,'{to}',to_jsonb(x)));
 END LOOP;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS a_tbs_split_email_job ON tbs_sync_jobs;
CREATE TRIGGER a_tbs_split_email_job BEFORE INSERT ON tbs_sync_jobs FOR EACH ROW WHEN (NEW.kind='email') EXECUTE FUNCTION tbs_split_email_job();

CREATE OR REPLACE FUNCTION tbs_accountant_line_fanout() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE s tbs_travel_settings%ROWTYPE; u text; BEGIN
 IF current_setting('tbs.accountant_fanout',true) IS DISTINCT FROM 'on' THEN RETURN NULL; END IF;
 SELECT * INTO s FROM tbs_travel_settings WHERE singleton;
 IF NEW.user_id IS DISTINCT FROM s.payout_notify_user THEN RETURN NULL; END IF;
 PERFORM set_config('tbs.accountant_fanout','',true);
 FOREACH u IN ARRAY s.payout_notify_users LOOP
  IF u<>NEW.user_id AND u ~ '^U[0-9a-f]{32}$' THEN
   INSERT INTO tbs_sync_jobs(kind,user_id,payload) VALUES('line',u,jsonb_set(NEW.payload,'{to}',to_jsonb(u)));
  END IF;
 END LOOP;
 PERFORM set_config('tbs.accountant_fanout','on',true);
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS tbs_accountant_line_fanout ON tbs_sync_jobs;
CREATE TRIGGER tbs_accountant_line_fanout AFTER INSERT ON tbs_sync_jobs FOR EACH ROW WHEN (NEW.kind='line') EXECUTE FUNCTION tbs_accountant_line_fanout();

DO $$ BEGIN
 IF to_regprocedure('tbs_trip_accountant_card_one(tbs_trips)') IS NULL THEN
  ALTER FUNCTION tbs_trip_accountant_card(tbs_trips) RENAME TO tbs_trip_accountant_card_one;
 END IF;
 IF to_regprocedure('tbs_travel_payout_reminder_one(timestamptz)') IS NULL THEN
  ALTER FUNCTION tbs_travel_payout_reminder(timestamptz) RENAME TO tbs_travel_payout_reminder_one;
 END IF;
 IF to_regprocedure('tbs_dashboard_auth_before_many_accountants(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_dashboard_auth(jsonb) RENAME TO tbs_dashboard_auth_before_many_accountants;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_trip_accountant_card(t tbs_trips) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM set_config('tbs.accountant_fanout','on',true);
 PERFORM tbs_trip_accountant_card_one(t);
 PERFORM set_config('tbs.accountant_fanout','',true);
END $$;

CREATE OR REPLACE FUNCTION tbs_travel_payout_reminder(ts timestamptz DEFAULT now()) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE n integer; BEGIN
 PERFORM set_config('tbs.accountant_fanout','on',true);
 n:=tbs_travel_payout_reminder_one(ts);
 PERFORM set_config('tbs.accountant_fanout','',true);
 RETURN n;
END $$;

CREATE OR REPLACE FUNCTION tbs_dashboard_auth(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; b jsonb:=COALESCE(payload->'body','{}'::jsonb); mails text[]; users text[]; r jsonb; s tbs_travel_settings%ROWTYPE; BEGIN
 IF op IS NULL OR op NOT IN ('travel-settings','travel-settings-save') THEN RETURN tbs_dashboard_auth_before_many_accountants(payload); END IF;
 IF op='travel-settings-save' AND jsonb_typeof(b)='object' AND (SELECT username FROM tbs_dashboard_actor(payload->>'sessionHash'))='crm' THEN
  IF b ? 'accountingEmails' THEN
   IF jsonb_typeof(b->'accountingEmails')<>'array' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the accounting emails.'); END IF;
   mails:=ARRAY(SELECT lower(btrim(x)) FROM jsonb_array_elements_text(b->'accountingEmails') WITH ORDINALITY e(x,n) WHERE btrim(x)<>'' GROUP BY lower(btrim(x)) ORDER BY min(n));
   IF cardinality(mails)>10 OR EXISTS(SELECT 1 FROM unnest(mails) m WHERE m !~ '^[^@\s,]+@[^@\s,]+\.[^@\s,]+$' OR length(m)>200) THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the accounting emails.');
   END IF;
   b:=(b-'accountingEmails')||jsonb_build_object('accountingEmail',array_to_string(mails,','));
  END IF;
  IF b ? 'payoutNotifyUsers' THEN
   IF jsonb_typeof(b->'payoutNotifyUsers')<>'array' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Check the accountants on LINE.'); END IF;
   users:=ARRAY(SELECT btrim(x) FROM jsonb_array_elements_text(b->'payoutNotifyUsers') WITH ORDINALITY e(x,n) WHERE btrim(x)<>'' GROUP BY btrim(x) ORDER BY min(n));
   IF cardinality(users)>10 OR EXISTS(SELECT 1 FROM unnest(users) u WHERE NOT EXISTS(SELECT 1 FROM tbs_employees e WHERE e.user_id=u AND e.user_id~'^U[0-9a-f]{32}$' AND COALESCE(e.status,'active')='active')) THEN
    RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose people with LINE for the accountant messages.');
   END IF;
   b:=(b-'payoutNotifyUsers')||jsonb_build_object('payoutNotify',COALESCE(users[1],''));
  END IF;
  payload:=jsonb_set(payload,'{body}',b);
 END IF;
 r:=tbs_dashboard_auth_before_many_accountants(payload);
 IF (r->>'ok') IS DISTINCT FROM 'true' OR jsonb_typeof(r->'settings')<>'object' THEN RETURN r; END IF;
 IF op='travel-settings-save' AND users IS NOT NULL THEN
  UPDATE tbs_travel_settings SET payout_notify_users=users WHERE singleton;
 ELSIF op='travel-settings-save' AND b ? 'payoutNotify' THEN
  UPDATE tbs_travel_settings SET payout_notify_users=CASE WHEN payout_notify_user IS NULL THEN '{}'::text[] ELSE ARRAY[payout_notify_user] END WHERE singleton;
 END IF;
 SELECT * INTO s FROM tbs_travel_settings WHERE singleton;
 r:=jsonb_set(r,'{settings,accountingEmails}',to_jsonb(COALESCE(string_to_array(s.accounting_email,','),'{}'::text[])));
 r:=jsonb_set(r,'{settings,payoutNotifyUsers}',to_jsonb(s.payout_notify_users));
 RETURN r;
END $$;
COMMIT;
