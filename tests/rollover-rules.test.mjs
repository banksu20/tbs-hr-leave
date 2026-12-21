import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','121_crm_hr','123_crm_people_sop','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','132_voice_delete','133_bigfive_english','134_bigfive_once','135_crm_photos','136_crm_holidays','144_rollover_rules','144_rollover_rules'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={},crmUser='HR')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser,crmRole:'hr',body})]))[0].r;
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");

const staff=async(id,no,start,annual,used=0,type='employee')=>{
 await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,nickname,status,start_date,employment_type) VALUES($1,$2,$1,$1,'active',$3,$4)",[id,no,start,type]);
 if(annual!==null)await q('INSERT INTO leave_quotas(user_id,year,annual_total,sick_total,personal_total,carried_over) VALUES($1,2050,$2,30,3,0)',[id,annual]);
 if(used)await take(id,used);
};
const take=async(id,days,month='05')=>{
 await q('ALTER TABLE leave_requests DISABLE TRIGGER USER');
 const dates=Array.from({length:days},(_,i)=>`2050-${month}-${String(i+1).padStart(2,'0')}`);
 await q("INSERT INTO leave_requests(user_id,user_name,leave_type,leave_days,start_date,end_date,selected_dates,status) VALUES($1,$1,'annual',$2,$3,$4,$5,'Approved')",[id,days,dates[0],dates.at(-1),dates.join(',')]);
 await q('ALTER TABLE leave_requests ENABLE TRIGGER USER');
};
await q("DELETE FROM leave_requests");await q("DELETE FROM leave_quotas");await q("UPDATE tbs_employees SET status='inactive'");
await staff('veteran',901,'2042-02-12',19,17);
await staff('third',902,'2047-06-07',12,10);
await staff('saver',903,'2046-05-03',14,8);
await staff('joiner',904,'2050-01-13',8.5,8);
await staff('newest',905,'2050-11-02',0);
await staff('undated',906,null,15,15);
await staff('exempt',907,'2040-01-01',0);await q("INSERT INTO tbs_leave_exemptions VALUES('exempt')");
await staff('trainee',908,'2050-01-01',null,0,'intern');
const roll=body=>crm('rollover',{sourceYear:2050,reconcile:false,expiresOn:'2051-03-31',overrides:[],action:'preview',...body});
const byId=r=>Object.fromEntries(r.rows.map(x=>[x.userId,x]));

test('entitlement follows service years and the three month start',async()=>{
 const e=async(d,y)=>Number((await q('SELECT tbs_annual_entitlement($1::date,$2) v',[d,y]))[0].v);
 for(const [d,y,v] of [['2018-02-12',2026,17],['2018-02-12',2027,18],['2022-11-02',2026,13],['2023-06-07',2026,12],['2026-01-13',2026,8.5],['2026-02-02',2026,8],['2026-06-04',2026,4],['2026-10-12',2026,0],['2026-10-12',2027,11.5],['2026-11-09',2027,10.5],['2026-10-01',2027,12]])assert.equal(await e(d,y),v,`${d} ${y}`);
 assert.equal((await q('SELECT tbs_annual_entitlement(NULL,2027) v'))[0].v,null);
});
test('the preview uses the rules, caps carryover at 2 and leaves interns out',async()=>{
 const r=byId(await roll());
 assert.equal(r.trainee,undefined);
 const got=id=>[Number(r[id].annualTotal),Number(r[id].carriedOver),r[id].note];
 assert.deepEqual(got('veteran'),[18,2,'6 extra days for time served']);
 assert.deepEqual(got('third'),[13,2,'1 extra day for time served']);
 assert.deepEqual(got('saver'),[14,2,'2 extra days for time served']);
 assert.equal(Number(r.saver.unusedAnnual),6);
 assert.deepEqual(got('joiner'),[12,0.5,'']);
 assert.deepEqual(got('newest'),[11,0,'Part year after 3 months']);
 assert.deepEqual(got('undated'),[15,0,'']);assert.equal(r.undated.startDate,null);
 assert.deepEqual(got('exempt'),[0,0,'']);
 assert.equal(r.veteran.startDate,'2042-02-12');
});
test('apply saves the previewed values and HR can still change a person',async()=>{
 const overrides=[{userId:'third',carriedOver:1,expiresOn:'2051-03-31',note:'Agreed',annualTotal:13,sickTotal:30,personalTotal:3}];
 const p=await roll({overrides});
 const a=await roll({overrides,action:'apply',token:p.token});
 assert.equal(a.saved,7);
 const s=Object.fromEntries((await q('SELECT * FROM leave_quotas WHERE year=2051')).map(x=>[x.user_id,x]));
 assert.equal(Number(s.veteran.annual_total),18);assert.equal(Number(s.saver.carried_over),2);
 assert.equal(Number(s.third.carried_over),1);assert.equal(s.third.note,'Agreed');
});
test('late leave changes recheck carryover without breaking the cap',async()=>{
 await take('saver',1,'12');await take('veteran',1,'12');await take('third',1,'12');
 const r=byId(await roll({reconcile:true}));
 assert.equal(Number(r.saver.carriedOver),2);
 assert.equal(Number(r.veteran.carriedOver),1);
 assert.equal(Number(r.third.carriedOver),0);
 assert.match(r.joiner.status,/Up to date/);
 assert.equal(Number(r.saver.annualTotal),14);
});
