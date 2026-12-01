BEGIN;
ALTER TABLE tbs_email_fallback_settings ADD COLUMN IF NOT EXISTS always_recipients jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(always_recipients)='array');
ALTER TABLE tbs_email_decision_links ADD COLUMN IF NOT EXISTS always boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION tbs_approval_already_handled(payload jsonb) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT tbs_approval_request_id(payload) IS NOT NULL AND (
  EXISTS(SELECT 1 FROM tbs_email_decision_links l WHERE l.request_id=tbs_approval_request_id(payload) AND NOT l.always)
  OR NOT EXISTS(SELECT 1 FROM leave_requests r WHERE r.id=tbs_approval_request_id(payload) AND lower(COALESCE(r.status,'')) IN ('pending','awaiting','awaiting approval')));
$$;
CREATE OR REPLACE FUNCTION tbs_queue_always_email(rid integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE r leave_requests%ROWTYPE; people jsonb; p jsonb; token text; expires timestamptz:=now()+interval '14 days'; n integer:=0; msg jsonb; BEGIN
 IF rid IS NULL THEN RETURN 0; END IF;
 SELECT always_recipients INTO people FROM tbs_email_fallback_settings WHERE singleton;
 SELECT * INTO r FROM leave_requests WHERE id=rid;
 IF NOT FOUND OR lower(COALESCE(r.status,'')) NOT IN ('pending','awaiting','awaiting approval') THEN RETURN 0; END IF;
 FOR p IN SELECT x FROM jsonb_array_elements(COALESCE(people,'[]'::jsonb)) x WHERE x->>'email' ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' LOOP
  CONTINUE WHEN EXISTS(SELECT 1 FROM tbs_email_decision_links WHERE request_id=rid AND recipient=lower(p->>'email') AND used_at IS NULL AND expires_at>now());
  token:=gen_random_uuid()::text;
  INSERT INTO tbs_email_decision_links(request_id,recipient,recipient_name,token_hash,expires_at,always)
   VALUES(rid,lower(p->>'email'),COALESCE(NULLIF(p->>'name',''),'Approver'),tbs_token_hash(token),expires,true);
  msg:=tbs_email_approval_payload(r,p,token,expires);
  msg:=jsonb_set(msg,'{html}',to_jsonb(replace(msg->>'html','ส่งทางอีเมลเพราะข้อความ LINE เดือนนี้เต็มแล้ว<br>Sent by email because LINE''s monthly message limit has been reached.','ส่งคำขอลาทุกรายการถึงคุณทางอีเมล<br>Every leave request is sent to you by email.')));
  INSERT INTO tbs_sync_jobs(kind,user_id,payload) VALUES('email',r.user_id,msg);
  n:=n+1;
 END LOOP;
 RETURN n;
END $$;
CREATE OR REPLACE FUNCTION tbs_sync_jobs_always_email() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 BEGIN
  PERFORM tbs_queue_always_email(tbs_approval_request_id(NEW.payload));
 EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Always-email approval skipped: %',SQLERRM;
 END;
 RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS tbs_sync_jobs_always_email ON tbs_sync_jobs;
CREATE TRIGGER tbs_sync_jobs_always_email AFTER INSERT ON tbs_sync_jobs FOR EACH ROW WHEN (NEW.kind='line') EXECUTE FUNCTION tbs_sync_jobs_always_email();
COMMIT;
