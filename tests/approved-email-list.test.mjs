import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','129_approved_email_list'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={},crmUser='Fon')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser,crmRole:'admin',body})]))[0].r;
const A='U'+'5'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,91,'Mali','Moon','Mali','SEO','active','employee')",[A]);
await q('ALTER TABLE leave_requests DISABLE TRIGGER USER');
await q('ALTER TABLE leave_requests ENABLE TRIGGER zz_tbs_approved_leave_email');
const leave=()=>q("INSERT INTO leave_requests(user_id,user_name,department,leave_type,leave_days,start_date,end_date,selected_dates,reason,status,source) VALUES($1,'x','SEO','annual',1,'2099-03-02','2099-03-02','2099-03-02','r','Pending','test') RETURNING id",[A]).then(r=>r[0].id);
const sentTo=async(id)=>(await q("SELECT payload->>'to' t FROM tbs_sync_jobs WHERE kind='email' AND (payload->>'requestId')::int=$1 ORDER BY t",[id])).map(r=>r.t);

test('the CRM link stays closed until the crm-hr account is on',async()=>{
 assert.equal((await crm('approved-email')).statusCode,503);
 await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
 const r=await crm('approved-email');
 assert.equal(r.ok,true);assert.deepEqual(r.emails,[]);
});

test('HR saves one list from the CRM and every approved leave is emailed to it',async()=>{
 const r=await crm('approved-email-save',{emails:[' Daniel@TBS-marketing.com','attendance.tbs@gmail.com','daniel@tbs-marketing.com','']});
 assert.equal(r.ok,true);
 assert.deepEqual(r.emails,['daniel@tbs-marketing.com','attendance.tbs@gmail.com']);
 assert.equal(r.updatedBy,'CRM · Fon');
 assert.deepEqual((await crm('approved-email')).emails,['daniel@tbs-marketing.com','attendance.tbs@gmail.com']);
 const id=await leave();
 await q("UPDATE leave_requests SET status='Approved' WHERE id=$1",[id]);
 assert.deepEqual(await sentTo(id),['attendance.tbs@gmail.com','daniel@tbs-marketing.com']);
 const audit=await q("SELECT target FROM tbs_dashboard_account_audit WHERE action='crm-approved-email-save'");
 assert.equal(audit.length,1);assert.match(audit[0].target,/2 emails · Fon/);
});

test('bad lists are refused and nothing changes',async()=>{
 for(const body of [{emails:['nope']},{emails:'a@x.com'},{emails:['a@x.com,b@x.com']},{emails:Array.from({length:11},(_,i)=>`a${i}@x.com`)},{}])
  assert.equal((await crm('approved-email-save',body)).statusCode,422,JSON.stringify(body));
 assert.equal((await crm('approved-email-save',{emails:['a@x.com']},' ')).statusCode,422);
 assert.deepEqual((await crm('approved-email')).emails,['daniel@tbs-marketing.com','attendance.tbs@gmail.com']);
});

test('an empty list stops the emails, other CRM operations still pass through, and the migration reruns safely',async()=>{
 assert.deepEqual((await crm('approved-email-save',{emails:[]})).emails,[]);
 const id=await leave();
 await q("UPDATE leave_requests SET status='Approved' WHERE id=$1",[id]);
 assert.deepEqual(await sentTo(id),[]);
 assert.equal((await crm('no-such-thing')).statusCode,403);
 await crm('approved-email-save',{emails:['a@x.com']});
 await db.exec(readFileSync('n8n/sql/129_approved_email_list.sql','utf8'));
 assert.deepEqual((await crm('approved-email')).emails,['a@x.com']);
});
