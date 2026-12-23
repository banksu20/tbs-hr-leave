BEGIN;
CREATE OR REPLACE FUNCTION tbs_office_window(uid text,d date) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT pl.days->(extract(isodow FROM d)::int::text) FROM tbs_office_plans pl WHERE pl.code=tbs_office_plan_of(uid);
$$;

CREATE OR REPLACE FUNCTION tbs_office_worked(uid text,d date,in_at timestamptz,out_at timestamptz) RETURNS integer LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN w IS NULL OR out_at IS NULL THEN 0
  ELSE tbs_office_worked(greatest(in_at,tbs_office_at(d,w->>0)),least(out_at,tbs_office_at(d,w->>1))) END
 FROM (SELECT tbs_office_window(uid,d) w) x;
$$;

CREATE OR REPLACE FUNCTION tbs_office_shift_json(x tbs_office_shifts,admin boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('id',x.id,'date',x.work_date,'in',x.in_at,'out',x.out_at,'missedOut',x.missed_out,
  'workedMin',tbs_office_worked(x.user_id,x.work_date,x.in_at,x.out_at),
  'inPhoto',EXISTS(SELECT 1 FROM tbs_office_photos p WHERE p.shift_id=x.id AND p.kind='in'),
  'outPhoto',EXISTS(SELECT 1 FROM tbs_office_photos p WHERE p.shift_id=x.id AND p.kind='out'))
 ||CASE WHEN admin THEN jsonb_build_object('userId',x.user_id,'employee',tbs_attendance_name(x.user_id),'inIp',host(x.in_ip),'outIp',host(x.out_ip)) ELSE '{}'::jsonb END;
$$;

CREATE OR REPLACE FUNCTION tbs_office_state(uid text,ip inet) RETURNS jsonb LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object('ok',true,'open',tbs_office_open(uid),
  'consented',EXISTS(SELECT 1 FROM tbs_office_consents c WHERE c.user_id=uid),
  'onNetwork',tbs_office_on_network(ip),
  'today',tbs_bkk_today(),
  'shiftToday',tbs_office_window(uid,tbs_bkk_today()),
  'settings',jsonb_build_object('workMinutes',s.work_minutes,'photoDays',s.photo_days),
  'current',(SELECT tbs_office_shift_json(x,false) FROM tbs_office_shifts x WHERE x.user_id=uid AND x.out_at IS NULL AND NOT x.missed_out ORDER BY x.id DESC LIMIT 1),
  'shifts',(SELECT COALESCE(jsonb_agg(tbs_office_shift_json(x,false) ORDER BY x.in_at DESC),'[]'::jsonb) FROM tbs_office_shifts x WHERE x.user_id=uid AND x.work_date>=tbs_bkk_today()-14),
  'weekMin',(SELECT COALESCE(sum(tbs_office_worked(x.user_id,x.work_date,x.in_at,x.out_at)),0) FROM tbs_office_shifts x WHERE x.user_id=uid AND x.work_date>=date_trunc('week',tbs_bkk_today())::date))
 FROM tbs_office_settings s WHERE s.singleton;
$$;
COMMIT;
