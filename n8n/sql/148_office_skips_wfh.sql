BEGIN;
CREATE OR REPLACE FUNCTION tbs_office_member(uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM tbs_employees e WHERE e.user_id=uid AND COALESCE(e.status,'active')='active' AND e.employment_type='employee')
  AND NOT EXISTS(SELECT 1 FROM tbs_attendance_people p WHERE p.user_id=uid AND p.active AND p.kind='wfh');
$$;

CREATE OR REPLACE FUNCTION tbs_office_open(uid text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT tbs_office_member(uid)
  AND (COALESCE((SELECT enabled FROM tbs_office_settings WHERE singleton),false) OR EXISTS(SELECT 1 FROM tbs_voice_testers t WHERE t.user_id=uid));
$$;

CREATE OR REPLACE FUNCTION tbs_office_overview(b jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE s tbs_office_settings%ROWTYPE; d_from date; d_to date; BEGIN
 PERFORM tbs_office_tidy(NULL);
 SELECT * INTO s FROM tbs_office_settings WHERE singleton;
 d_from:=COALESCE(NULLIF(b->>'from','')::date,date_trunc('month',tbs_bkk_today())::date);
 d_to:=least(COALESCE(NULLIF(b->>'to','')::date,tbs_bkk_today()),d_from+92);
 RETURN jsonb_build_object('ok',true,'from',d_from,'to',d_to,'today',tbs_bkk_today(),
  'settings',jsonb_build_object('enabled',s.enabled,'workMinutes',s.work_minutes,'breakMinutes',s.break_minutes,'breakAfterMinutes',s.break_after_minutes,'photoDays',s.photo_days,'updatedAt',s.updated_at,'updatedBy',s.updated_by),
  'staff',(SELECT count(*) FROM tbs_employees e WHERE tbs_office_member(e.user_id)),
  'testers',(SELECT COALESCE(jsonb_agg(tbs_attendance_name(t.user_id) ORDER BY 1),'[]'::jsonb) FROM tbs_voice_testers t JOIN tbs_employees e ON e.user_id=t.user_id WHERE tbs_office_member(e.user_id)),
  'consented',(SELECT count(*) FROM tbs_office_consents),
  'plans',(SELECT jsonb_agg(jsonb_build_object('code',code,'name',name,'days',days) ORDER BY code) FROM tbs_office_plans),
  'people',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',e.user_id,'no',e.tbs_id,'name',tbs_attendance_name(e.user_id),'department',e.department,'plan',tbs_office_plan_of(e.user_id),'consented',EXISTS(SELECT 1 FROM tbs_office_consents c WHERE c.user_id=e.user_id)) ORDER BY e.tbs_id NULLS LAST,e.first_name),'[]'::jsonb)
   FROM tbs_employees e WHERE tbs_office_member(e.user_id)),
  'networks',(SELECT COALESCE(jsonb_agg(jsonb_build_object('id',n.id,'network',n.network::text,'label',n.label,'addedBy',n.added_by,'addedAt',n.added_at) ORDER BY n.id),'[]'::jsonb) FROM tbs_office_networks n),
  'refused',(SELECT COALESCE(jsonb_agg(jsonb_build_object('network',g.net::text,'tries',g.tries,'last',g.last,'people',g.people) ORDER BY g.last DESC),'[]'::jsonb) FROM (
    SELECT f.net,count(*) tries,max(f.at) last,COALESCE(jsonb_agg(DISTINCT tbs_attendance_name(f.user_id)) FILTER (WHERE f.user_id IS NOT NULL),'[]'::jsonb) people
    FROM (SELECT tbs_office_network_of(ip) net,user_id,at FROM tbs_office_refused WHERE at>now()-interval '7 days' AND NOT tbs_office_on_network(ip)) f
    GROUP BY f.net ORDER BY max(f.at) DESC LIMIT 20) g),
  'shifts',(SELECT COALESCE(jsonb_agg(tbs_office_shift_json(x,true) ORDER BY x.in_at DESC),'[]'::jsonb) FROM tbs_office_shifts x WHERE x.work_date BETWEEN d_from AND d_to));
END $$;

CREATE OR REPLACE FUNCTION tbs_office_report(b jsonb) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE m date; BEGIN
 IF COALESCE(b->>'month','')!~'^\d{4}-(0[1-9]|1[0-2])$' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a month.'); END IF;
 m:=(b->>'month'||'-01')::date;
 PERFORM tbs_office_tidy(NULL);
 RETURN jsonb_build_object('ok',true,'month',b->>'month','from',m,'to',(m+interval '1 month')::date-1,'createdAt',now(),
  'plans',(SELECT jsonb_agg(jsonb_build_object('code',code,'name',name,'days',days) ORDER BY code) FROM tbs_office_plans),
  'people',(SELECT COALESCE(jsonb_agg(p ORDER BY (p->>'no')::integer NULLS LAST,p->>'name'),'[]'::jsonb) FROM (
   SELECT jsonb_build_object('no',e.tbs_id,'name',COALESCE(NULLIF(e.nickname,''),e.first_name),'fullName',tbs_attendance_name(e.user_id),'department',e.department,'plan',tbs_office_plan_of(e.user_id),
    'days',(SELECT jsonb_agg(jsonb_build_object('date',d::date,'dow',extract(isodow FROM d)::integer,
      'holiday',(SELECT COALESCE(NULLIF(w.note,''),'Holiday') FROM tbs_work_calendar w WHERE w.day=d::date AND NOT w.working),
      'start',pl.days->extract(isodow FROM d)::text->>0,'end',pl.days->extract(isodow FROM d)::text->>1,
      'leave',tbs_office_leave_on(e.user_id,d::date),
      'punches',(SELECT COALESCE(jsonb_agg(jsonb_build_object('in',tbs_office_bkk(x.in_at),'out',CASE WHEN x.out_at IS NOT NULL THEN tbs_office_bkk(x.out_at) END,'inAt',x.in_at,'outAt',x.out_at,'missedOut',x.missed_out) ORDER BY x.in_at),'[]'::jsonb)
        FROM tbs_office_shifts x WHERE x.user_id=e.user_id AND x.work_date=d::date)) ORDER BY d)
     FROM generate_series(m,(m+interval '1 month')::date-1,interval '1 day') d)) p
   FROM tbs_employees e JOIN tbs_office_plans pl ON pl.code=tbs_office_plan_of(e.user_id)
   WHERE tbs_office_member(e.user_id)) q));
END $$;

CREATE OR REPLACE FUNCTION tbs_office_admin(op text,b jsonb,tag text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE ip inet; net cidr; BEGIN
 IF op='office-overview' THEN RETURN tbs_office_overview(b); END IF;
 IF op='office-report' THEN RETURN tbs_office_report(b); END IF;
 IF op='office-photo' THEN
  IF COALESCE(b->>'shiftId','')!~'^[1-9][0-9]{0,8}$' OR COALESCE(b->>'kind','') NOT IN ('in','out') THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Invalid photo'); END IF;
  RETURN COALESCE((SELECT jsonb_build_object('ok',true,'mime','image/jpeg','content',translate(encode(content,'base64'),E'\n','')) FROM tbs_office_photos WHERE shift_id=(b->>'shiftId')::integer AND kind=b->>'kind'),
   jsonb_build_object('ok',false,'statusCode',404,'error','Photo not found.'));
 END IF;
 IF op='office-settings-save' THEN
  IF jsonb_typeof(b->'enabled')<>'boolean' THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose on or off.'); END IF;
  UPDATE tbs_office_settings SET enabled=(b->>'enabled')::boolean,updated_at=now(),updated_by=tag WHERE singleton;
 ELSIF op='office-network-add' THEN
  IF strpos(COALESCE(b->>'network',''),'/')>0 THEN
   BEGIN
    net:=btrim(b->>'network')::cidr;
   EXCEPTION WHEN others THEN net:=NULL;
   END;
  ELSE
   net:=tbs_office_network_of(tbs_office_ip(b->>'network'));
  END IF;
  IF net IS NULL THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Enter a network address.'); END IF;
  IF (family(net)=4 AND masklen(net)<24) OR (family(net)=6 AND masklen(net)<48) THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','That network is too wide.'); END IF;
  INSERT INTO tbs_office_networks(network,label,added_by) VALUES(net,NULLIF(left(btrim(COALESCE(b->>'label','')),60),''),tag) ON CONFLICT(network) DO UPDATE SET label=COALESCE(EXCLUDED.label,tbs_office_networks.label);
 ELSIF op='office-person-plan' THEN
  IF NOT tbs_office_member(b->>'userId') THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Employee not found.'); END IF;
  IF NOT EXISTS(SELECT 1 FROM tbs_office_plans WHERE code=b->>'plan') THEN RETURN jsonb_build_object('ok',false,'statusCode',422,'error','Choose a shift.'); END IF;
  INSERT INTO tbs_office_people(user_id,plan,updated_by) VALUES(b->>'userId',b->>'plan',tag)
   ON CONFLICT(user_id) DO UPDATE SET plan=EXCLUDED.plan,updated_by=EXCLUDED.updated_by,updated_at=now();
 ELSIF op='office-network-remove' THEN
  DELETE FROM tbs_office_networks WHERE id=NULLIF(b->>'id','')::integer;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Network not found.'); END IF;
 ELSE
  RETURN jsonb_build_object('ok',false,'statusCode',404,'error','Unknown office operation.');
 END IF;
 RETURN tbs_office_overview(b);
END $$;
COMMIT;
