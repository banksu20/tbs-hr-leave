BEGIN;
UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm';

DO $$
DECLARE d text; n text; BEGIN
 d:=pg_get_functiondef('tbs_trip_accountant_card(tbs_trips)'::regprocedure);
 IF position('crm.womenrefugeeroute.org' IN d)=0 THEN
  n:=replace(d,'COALESCE(base,''https://tbs-hr-leave.vercel.app'')||''/ceo?view=travel&trip=''','''https://crm.womenrefugeeroute.org/accounting/travel?trip=''');
  IF n=d THEN RAISE EXCEPTION 'tbs_trip_accountant_card link anchor not found'; END IF;
  EXECUTE n;
 END IF;
 d:=pg_get_functiondef('tbs_travel_payout_reminder(timestamptz)'::regprocedure);
 IF position('crm.womenrefugeeroute.org' IN d)=0 THEN
  n:=replace(d,'COALESCE(base,''https://tbs-hr-leave.vercel.app'')||''/ceo?view=travel&tab=payout&month=''','''https://crm.womenrefugeeroute.org/accounting/travel?tab=payout&month=''');
  IF n=d THEN RAISE EXCEPTION 'tbs_travel_payout_reminder link anchor not found'; END IF;
  EXECUTE n;
 END IF;
 IF to_regprocedure('tbs_dashboard_auth_before_crm_move(jsonb)') IS NULL THEN
  ALTER FUNCTION tbs_dashboard_auth(jsonb) RENAME TO tbs_dashboard_auth_before_crm_move;
 END IF;
END $$;

CREATE OR REPLACE FUNCTION tbs_dashboard_auth(payload jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE op text:=payload->>'operation'; actor tbs_dashboard_accounts%ROWTYPE; BEGIN
 IF op IN ('travel-trips','travel-trip','travel-receipt','travel-decide','travel-mark','travel-payout','travel-payout-paid',
  'travel-settings','travel-settings-save','travel-access-save','travel-form','travel-form-save','travel-form-reset','travel-form-email',
  'travel-trip-form','travel-trip-form-save','travel-trip-form-reset','travel-trip-form-email') THEN
  SELECT * INTO actor FROM tbs_dashboard_actor(payload->>'sessionHash');
  IF actor.id IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',401,'error','Sign in required'); END IF;
  IF actor.username<>'crm' THEN RETURN jsonb_build_object('ok',false,'statusCode',410,'error','Travel claims moved to the CRM. Open Accounting → Travel Claims there.'); END IF;
 END IF;
 RETURN tbs_dashboard_auth_before_crm_move(payload);
END $$;
COMMIT;
