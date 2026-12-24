import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','121_crm_hr','123_crm_people_sop','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','132_voice_delete','133_bigfive_english','134_bigfive_once','135_crm_photos','136_crm_holidays','146_attendance_failures','147_office_clock','147_office_clock','148_office_skips_wfh','148_office_skips_wfh','149_office_interns','149_office_interns','150_office_shift_editor','151_office_shift_hours','152_office_set_clock_out','150_office_shift_editor','151_office_shift_hours','152_office_set_clock_out'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
const emp=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify(payload)]))[0].r;
const crm=async(operation,body={})=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser:'HR',crmRole:'hr',body})]))[0].r;
const A='U'+'a'.repeat(32),B='U'+'b'.repeat(32),I='U'+'c'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,17,'Pang','P','pang','tbs','active','employee'),($2,6,'Bill','B','bill','tbs','active','employee'),($3,90,'Intern','I','int','tbs','active','intern')",[A,B,I]);
const pic='/9j/'+'A'.repeat(2000);
const office='203.0.113.7',home='198.51.100.9';

test('office clock-in stays closed until HR turns it on, except for testers',async()=>{
 let st=await emp('office-state',{accountId:A,ip:office});
 assert.equal(st.ok,true);assert.equal(st.open,false);
 assert.equal((await emp('office-in',{accountId:A,ip:office,photo:pic})).statusCode,403);
 await q('INSERT INTO tbs_voice_testers(user_id) VALUES($1)',[A]);
 assert.equal((await emp('office-state',{accountId:A,ip:office})).open,true);
 assert.equal((await emp('office-state',{accountId:B,ip:office})).open,false);
 assert.equal((await emp('office-state',{accountId:I,ip:office})).open,false);
});

test('clocking in needs the notice, TBS WiFi and a selfie',async()=>{
 assert.equal((await emp('office-in',{accountId:A,ip:office,photo:pic})).statusCode,428);
 let st=await emp('office-consent',{accountId:A,ip:home});
 assert.equal(st.consented,true);assert.equal(st.onNetwork,false);
 let r=await emp('office-in',{accountId:A,ip:office,photo:pic});
 assert.equal(r.statusCode,403);assert.match(r.error,/TBS WiFi/);
 let o=await crm('office-overview');
 assert.equal(o.refused.length,1);assert.equal(o.refused[0].network,office+'/32');
 o=await crm('office-network-add',{network:office,label:'TBS WiFi'});
 assert.equal(o.networks[0].network,office+'/32');assert.equal(o.refused.length,0);
 assert.equal((await crm('office-network-add',{network:'10.0.0.0/8'})).statusCode,422);
 assert.equal((await crm('office-network-add',{network:'nope'})).statusCode,422);
 assert.equal((await emp('office-in',{accountId:A,ip:office,photo:'nope'})).statusCode,422);
 assert.equal((await emp('office-in',{accountId:A,ip:home,photo:pic})).statusCode,403);
 st=await emp('office-in',{accountId:A,ip:office,photo:pic});
 assert.equal(st.ok,true);assert.ok(st.current);assert.equal(st.current.inPhoto,true);
 assert.equal((await emp('office-in',{accountId:A,ip:office,photo:pic})).statusCode,409);
 await q("UPDATE tbs_office_shifts SET in_at=now()-interval '2 hours'");
 st=await emp('office-out',{accountId:A,ip:office,photo:pic});
 assert.equal(st.ok,true);assert.equal(st.current,null);assert.equal(st.shifts[0].outPhoto,true);
 assert.equal((await emp('office-out',{accountId:A,ip:office,photo:pic})).statusCode,409);
});

test('IPv6 phones match the office /64 and the old clock-in is untouched',async()=>{
 await crm('office-network-add',{network:'2001:db8:1:2::abcd'});
 const o=await crm('office-overview');
 assert.ok(o.networks.some(n=>n.network==='2001:db8:1:2::/64'));
 assert.equal((await emp('office-state',{accountId:A,ip:'2001:db8:1:2:ffff::1'})).onNetwork,true);
 assert.equal((await emp('office-state',{accountId:A,ip:'2001:db8:1:3::1'})).onNetwork,false);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_attendance_shifts'))[0].n,0);
 assert.equal((await emp('attendance-state',{accountId:A})).ok,true);
});

test('HR can switch it on for full-time staff and interns, set shifts, see photos and the month report',async()=>{
 let o=await crm('office-settings-save',{enabled:true});
 assert.equal(o.settings.enabled,true);assert.equal(o.settings.updatedBy,'CRM · HR');
 assert.equal((await emp('office-state',{accountId:B,ip:office})).open,true);
 assert.equal((await emp('office-state',{accountId:I,ip:office})).open,true);
 assert.equal((await emp('office-in',{accountId:I,ip:home,photo:pic})).statusCode,428);
 o=await crm('office-person-plan',{userId:B,plan:'bill'});
 assert.equal(o.people.find(p=>p.id===B).plan,'bill');
 assert.equal((await crm('office-person-plan',{userId:B,plan:'nope'})).statusCode,422);
 const sid=o.shifts[0].id;
 const ph=await crm('office-photo',{shiftId:String(sid),kind:'in'});
 assert.equal(ph.ok,true);assert.ok(ph.content.startsWith('/9j/'));
 await q("INSERT INTO tbs_office_shifts(user_id,work_date,in_at,out_at,in_ip) VALUES($1,'2026-11-02',tbs_office_at('2026-11-02','09:12'),tbs_office_at('2026-11-02','16:20'),$2)",[A,office]);
 await q("INSERT INTO tbs_work_calendar(day,working,note) VALUES('2026-11-03',false,'Test Day') ON CONFLICT(day) DO UPDATE SET working=false,note='Test Day'");
 await q("SET session_replication_role=replica");
 await q("INSERT INTO leave_requests(user_id,leave_type,leave_days,start_date,end_date,selected_dates,status) VALUES($1,'annual',1,'2026-11-04','2026-11-04','2026-11-04','Approved')",[A]);
 await q("SET session_replication_role=origin");
 const r=await crm('office-report',{month:'2026-11'});
 assert.equal(r.ok,true);
 const pang=r.people.find(p=>p.name==='pang');
 assert.equal(pang.days.length,30);assert.equal(pang.plan,'standard');
 const mon=pang.days.find(d=>d.date==='2026-11-02');
 assert.deepEqual([mon.dow,mon.start,mon.end,mon.punches[0].in,mon.punches[0].out],[1,'09:00','16:30','09:12','16:20']);
 assert.equal(pang.days.find(d=>d.date==='2026-11-03').holiday,'Test Day');
 assert.equal(pang.days.find(d=>d.date==='2026-11-04').leave.type,'annual');
 assert.equal(pang.days.find(d=>d.date==='2026-11-06').end,'15:30');
 assert.equal(pang.days.find(d=>d.date==='2026-11-07').start,null);
 assert.equal(r.people.find(p=>p.name==='bill').days.find(d=>d.date==='2026-11-02').start,'10:00');
 assert.equal(r.people.some(p=>p.name==='int'),false);
 assert.equal((await crm('office-report',{month:'2026-13'})).statusCode,422);
});

test('a forgotten clock-out is marked missed after 16 hours',async()=>{
 await q('DELETE FROM tbs_office_shifts WHERE out_at IS NULL');
 await emp('office-consent',{accountId:B,ip:office});
 assert.equal((await emp('office-in',{accountId:B,ip:office,photo:pic})).ok,true);
 await q("UPDATE tbs_office_shifts SET in_at=now()-interval '17 hours' WHERE user_id=$1 AND out_at IS NULL",[B]);
 const st=await emp('office-state',{accountId:B,ip:office});
 assert.equal(st.current,null);assert.equal(st.shifts[0].missedOut,true);
 assert.equal((await emp('office-in',{accountId:B,ip:office,photo:pic})).ok,true);
});

test('people set to work from home are left out of full-time office clock-in',async()=>{
 const W='U'+'d'.repeat(32);
 await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,40,'Home','H','home','tbs','active','employee')",[W]);
 await q('INSERT INTO tbs_voice_testers(user_id) VALUES($1) ON CONFLICT DO NOTHING',[W]);
 assert.equal((await emp('office-state',{accountId:W,ip:office})).open,true);
 let o=await crm('office-overview');const before=o.staff;
 assert.ok(o.people.some(p=>p.id===W));
 await q("INSERT INTO tbs_attendance_people(user_id,active,kind,wfh_days) VALUES($1,true,'wfh','{1,2,3,4,5}')",[W]);
 assert.equal((await emp('office-state',{accountId:W,ip:office})).open,false);
 assert.equal((await emp('office-in',{accountId:W,ip:office,photo:pic})).statusCode,403);
 o=await crm('office-overview');
 assert.equal(o.staff,before-1);assert.ok(!o.people.some(p=>p.id===W));assert.ok(!o.testers.includes('Home H'));
 const r=await crm('office-report',{month:'2026-12'});
 assert.ok(!r.people.some(p=>p.no===40));
 assert.equal((await crm('office-person-plan',{userId:W,plan:'mgr'})).statusCode,404);
 await q("UPDATE tbs_attendance_people SET active=false WHERE user_id=$1",[W]);
 assert.ok((await crm('office-overview')).people.some(p=>p.id===W));
});

test('interns use office clock-in too and are listed on their own',async()=>{
 const N='U'+'e'.repeat(32);
 await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,91,'Nia','N','nia','SEM','active','intern')",[N]);
 await q('INSERT INTO tbs_voice_testers(user_id) VALUES($1),($2) ON CONFLICT DO NOTHING',[N,I]);
 assert.equal((await emp('office-state',{accountId:N,ip:office})).open,true);
 const full=await crm('office-overview'),interns=await crm('office-overview',{group:'intern'});
 assert.ok(!full.people.some(p=>p.id===N||p.id===I));
 assert.deepEqual(interns.people.map(p=>p.id).sort(),[I,N].sort());
 assert.equal(interns.staff,2);
 await emp('office-consent',{accountId:N,ip:office});
 const away=await emp('office-in',{accountId:N,ip:home,photo:pic});
 assert.equal(away.statusCode,403);assert.match(away.error,/TBS WiFi/);
 assert.equal((await emp('office-in',{accountId:N,ip:office,photo:pic})).ok,true);
 assert.ok((await crm('office-overview',{group:'intern'})).shifts.some(x=>x.userId===N));
 assert.ok(!(await crm('office-overview')).shifts.some(x=>x.userId===N));
 const r=await crm('office-report',{month:'2026-12',group:'intern'});
 assert.deepEqual(r.people.map(p=>p.no).sort(),[90,91]);
 assert.equal((await crm('office-person-plan',{userId:N,plan:'bill'})).ok,true);
 await q("INSERT INTO tbs_attendance_people(user_id,active,kind,wfh_days) VALUES($1,true,'wfh','{1,2,3,4,5}')",[N]);
 assert.ok(!(await crm('office-overview',{group:'intern'})).people.some(p=>p.id===N));
 assert.equal((await emp('office-state',{accountId:N,ip:office})).open,false);
});

test('HR can add, edit and delete shifts',async()=>{
 let o=await crm('office-plan-save',{name:'Late team',days:{'1':['10:00','18:00'],'5':['10:00','17:30']}});
 assert.equal(o.ok,true);
 const p=o.plans.find(x=>x.name==='Late team');
 assert.equal(p.code,'late-team');assert.deepEqual(p.days,{'1':['10:00','18:00'],'5':['10:00','17:30']});
 assert.equal((await crm('office-plan-save',{name:'late team',days:{'1':['09:00','17:00']}})).statusCode,409);
 assert.equal((await crm('office-plan-save',{name:'Bad',days:{'1':['18:00','09:00']}})).statusCode,422);
 assert.equal((await crm('office-plan-save',{name:'Bad',days:{'8':['09:00','17:00']}})).statusCode,422);
 assert.equal((await crm('office-plan-save',{name:'Bad',days:{}})).statusCode,422);
 assert.equal((await crm('office-plan-save',{name:'',days:{'1':['09:00','17:00']}})).statusCode,422);
 o=await crm('office-plan-save',{code:'bill',name:'Bill',days:{'1':['10:00','18:00'],'2':['10:00','18:00'],'3':['10:00','18:00'],'4':['10:00','18:00'],'5':['10:00','17:30']}});
 assert.deepEqual(o.plans.find(x=>x.code==='bill').days['1'],['10:00','18:00']);
 assert.equal((await crm('office-plan-save',{code:'nope',name:'X',days:{'1':['09:00','17:00']}})).statusCode,404);
 assert.equal((await crm('office-plan-remove',{code:'standard'})).statusCode,409);
 assert.equal((await crm('office-person-plan',{userId:B,plan:'late-team'})).ok,true);
 assert.equal((await crm('office-plan-remove',{code:'late-team'})).statusCode,409);
 await crm('office-person-plan',{userId:B,plan:'standard'});
 o=await crm('office-plan-remove',{code:'late-team'});
 assert.equal(o.ok,true);assert.ok(!o.plans.some(x=>x.code==='late-team'));
 const audit=await q("SELECT action FROM tbs_dashboard_account_audit WHERE action LIKE 'crm-office-plan%' ORDER BY id");
 assert.ok(audit.some(x=>x.action==='crm-office-plan-save')&&audit.some(x=>x.action==='crm-office-plan-remove'));
 assert.equal((await crm('office-overview')).ok,true);
});

test('worked hours count only time inside the shift',async()=>{
 const C='U'+'f'.repeat(32);
 await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,91,'Shift','S','shift','tbs','active','employee')",[C]);
 const add=(d,a,b)=>q("INSERT INTO tbs_office_shifts(user_id,work_date,in_at,out_at,in_ip) VALUES($1,$2::date,tbs_office_at($2::date,$3),tbs_office_at($2::date,$4),$5)",[C,d,a,b,office]);
 await add('2026-12-22','08:00','18:00');
 await add('2026-12-25','09:00','17:00');
 await add('2026-12-26','09:00','17:00');
 const o=await crm('office-overview',{from:'2026-12-21',to:'2026-12-27'});
 const m=Object.fromEntries(o.shifts.filter(x=>x.userId===C).map(x=>[x.date,x.workedMin]));
 assert.equal(m['2026-12-22'],420);
 assert.equal(m['2026-12-25'],330);
 assert.equal(m['2026-12-26'],0);
 const st=await emp('office-state',{accountId:C,ip:office});
 assert.ok(st.shiftToday===null||Array.isArray(st.shiftToday));
});

test('HR can set a forgotten clock-out',async()=>{
 const D='U'+'g'.repeat(32);
 await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,92,'Forgot','F','forgot','tbs','active','employee')",[D]);
 const [{id}]=await q("INSERT INTO tbs_office_shifts(user_id,work_date,in_at,in_ip,missed_out) VALUES($1,'2026-12-22',tbs_office_at('2026-12-22','08:20'),$2,true) RETURNING id",[D,office]);
 assert.equal((await crm('office-set-out',{id:String(id),time:'8:00'})).statusCode,422);
 assert.equal((await crm('office-set-out',{id:String(id),time:'08:00'})).statusCode,422);
 assert.equal((await crm('office-set-out',{id:'999999',time:'17:00'})).statusCode,404);
 assert.equal((await crm('office-set-out',{id:String(id),time:'17:00'})).ok,true);
 assert.equal((await crm('office-set-out',{id:String(id),time:'17:30'})).statusCode,409);
 const o=await crm('office-overview',{from:'2026-12-21',to:'2026-12-27'});
 const s=o.shifts.find(x=>x.id===id);
 assert.equal(s.missedOut,false);assert.equal(s.edited,true);assert.equal(s.editedBy,'CRM · HR');assert.equal(s.workedMin,420);
 const audit=await q("SELECT target FROM tbs_dashboard_account_audit WHERE action='crm-office-set-out'");
 assert.equal(audit.length,1);assert.match(audit[0].target,/17:00/);
});
