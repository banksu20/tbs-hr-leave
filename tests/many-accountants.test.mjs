import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={})=>(await q('SELECT tbs_crm_accounting($1::jsonb) r',[JSON.stringify({operation,body,crmUser:'Fon'})]))[0].r;
const S='U'+'a'.repeat(32),A1='U'+'b'.repeat(32),A2='U'+'c'.repeat(32),OFF='U'+'d'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,97,'Somchai','J','Som','Sale','active','employee'),($2,98,'Da','H','Da','Account','active','employee'),($3,99,'Fon','K','Fon','Account','active','employee'),($4,100,'Old','X','Old','Account','inactive','employee')",[S,A1,A2,OFF]);
const trip=async(status='open')=>{
 const id=(await q("INSERT INTO tbs_trips(user_id,trip_date,purpose,deal_ref,mode,start_from,rate,status) VALUES($1,(now() AT TIME ZONE 'Asia/Bangkok')::date,'care',NULL,'car','office',7,$2) RETURNING id",[S,status]))[0].id;
 await q("INSERT INTO tbs_trip_stops(trip_id,seq,client_name,lat,lng) VALUES($1,1,'Client A',13.74,100.53)",[id]);
 await q("INSERT INTO tbs_trip_receipts(trip_id,kind,mime,content,amount) VALUES($1,'toll','image/png',$2,50)",[id,Buffer.from('r'+id)]);
 return id;
};
const lineTo=async(u)=>(await q("SELECT count(*)::int n FROM tbs_sync_jobs WHERE kind='line' AND user_id=$1",[u]))[0].n;

test('the CRM saves several accounting emails and several accountants on LINE',async()=>{
 const r=await crm('travel-settings-save',{accountingEmails:[' Acc@Example.com','boss@example.com','acc@example.com',''],payoutNotifyUsers:[A1,A2,A1]});
 assert.equal(r.ok,true,JSON.stringify(r));
 assert.deepEqual(r.settings.accountingEmails,['acc@example.com','boss@example.com']);
 assert.deepEqual(r.settings.payoutNotifyUsers,[A1,A2]);
 assert.equal(r.settings.payoutNotify,A1);
 const s=await crm('travel-settings');
 assert.deepEqual(s.settings.accountingEmails,['acc@example.com','boss@example.com']);assert.deepEqual(s.settings.payoutNotifyUsers,[A1,A2]);
 assert.equal((await crm('travel-settings-save',{accountingEmails:['nope']})).statusCode,422);
 assert.equal((await crm('travel-settings-save',{accountingEmails:'a@x.com'})).statusCode,422);
 assert.equal((await crm('travel-settings-save',{payoutNotifyUsers:[OFF]})).statusCode,422);
 assert.equal((await crm('travel-settings-save',{accountingEmails:Array.from({length:11},(_,i)=>`a${i}@x.com`)})).statusCode,422);
 assert.deepEqual((await crm('travel-settings')).settings.accountingEmails,['acc@example.com','boss@example.com']);
});

test('every accountant on LINE gets the finished-trip card and the month-end totals',async()=>{
 const id=await trip();
 await q('SELECT tbs_trip_finish($1,false)',[id]);
 assert.equal(await lineTo(A1),1);assert.equal(await lineTo(A2),1);
 const p=(await q("SELECT payload FROM tbs_sync_jobs WHERE kind='line' AND user_id=$1",[A2]))[0].payload;
 assert.equal(p.to,A2);
 await q("UPDATE tbs_travel_settings SET last_payout_month=NULL");
 await q("UPDATE tbs_trips SET trip_date=(date_trunc('month',now() AT TIME ZONE 'Asia/Bangkok')-interval '1 month')::date WHERE id=$1",[id]);
 assert.equal((await q("SELECT tbs_travel_payout_reminder((date_trunc('month',now() AT TIME ZONE 'Asia/Bangkok')+interval '8 hours') AT TIME ZONE 'Asia/Bangkok') n"))[0].n,1);
 assert.equal(await lineTo(A1),2);assert.equal(await lineTo(A2),2);
});

test('the reimbursement form is emailed to each accounting address on its own',async()=>{
 const id=await trip('submitted');
 const sent=await crm('travel-trip-form-email',{tripId:id,pdf:'JVBERi0'+'A'.repeat(300)});
 assert.equal(sent.ok,true,JSON.stringify(sent));
 assert.equal(sent.sentTo,'a•••@example.com, b•••@example.com');
 const to=(await q("SELECT payload->>'to' t FROM tbs_sync_jobs WHERE kind='email' AND payload->>'trip'=$1 ORDER BY t",[String(id)])).map(r=>r.t);
 assert.deepEqual(to,['acc@example.com','boss@example.com']);
 assert.equal((await crm('travel-trip-form',{tripId:id})).mailTo,'a•••@example.com, b•••@example.com');
});

test('one accountant and one email still work the old way, and clearing them turns messages off',async()=>{
 const r=await crm('travel-settings-save',{accountingEmail:'solo@example.com',payoutNotify:A2});
 assert.deepEqual(r.settings.accountingEmails,['solo@example.com']);assert.deepEqual(r.settings.payoutNotifyUsers,[A2]);
 const before=await lineTo(A1);
 await q('SELECT tbs_trip_finish($1,false)',[await trip()]);
 assert.equal(await lineTo(A1),before);
 const off=await crm('travel-settings-save',{accountingEmails:[],payoutNotifyUsers:[]});
 assert.deepEqual(off.settings.accountingEmails,[]);assert.deepEqual(off.settings.payoutNotifyUsers,[]);assert.equal(off.settings.payoutNotify,null);
 const n=await lineTo(A2);
 await q('SELECT tbs_trip_finish($1,false)',[await trip()]);
 assert.equal(await lineTo(A2),n);
 assert.equal((await crm('travel-trip-form-email',{tripId:await trip('submitted'),pdf:'JVBERi0'+'A'.repeat(300)})).statusCode,409);
});

test('running the migration again keeps the settings',async()=>{
 await crm('travel-settings-save',{accountingEmails:['a@x.com','b@x.com'],payoutNotifyUsers:[A1,A2]});
 await db.exec(readFileSync('n8n/sql/122_many_accountants.sql','utf8'));
 const s=await crm('travel-settings');
 assert.deepEqual(s.settings.accountingEmails,['a@x.com','b@x.com']);assert.deepEqual(s.settings.payoutNotifyUsers,[A1,A2]);
});
