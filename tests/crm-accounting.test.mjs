import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={},crmUser='Fon Accounting')=>(await q('SELECT tbs_crm_accounting($1::jsonb) r',[JSON.stringify({operation,body,crmUser})]))[0].r;
const S='U'+'7'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,81,'Kochakorn','Kei','Ko','Sale','active','employee')",[S]);
const trip=async(status,receipt)=>{
 const id=(await q("INSERT INTO tbs_trips(user_id,trip_date,purpose,deal_ref,mode,start_from,rate,status,flags) VALUES($1,(now() AT TIME ZONE 'Asia/Bangkok')::date,'deal','Q2026/2001','car','office',7,$2,$3) RETURNING id",[S,status,status==='flagged'?['too_fast']:[]]))[0].id;
 await q("INSERT INTO tbs_trip_stops(trip_id,seq,client_name,lat,lng) VALUES($1,1,'Client A',13.8,100.6)",[id]);
 if(receipt)await q("INSERT INTO tbs_trip_receipts(trip_id,kind,mime,content,amount) VALUES($1,'toll','image/png',$2,50)",[id,Buffer.from('png')]);
 return id;
};

test('the CRM link stays closed until the crm account is turned on, and never opens other dashboard operations',async()=>{
 assert.equal((await crm('travel-trips')).statusCode,503);
 await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm'");
 for(const op of ['hr-people','accounts','travel-form','travel-form-save','travel-place',null])assert.equal((await crm(op)).statusCode,403);
 assert.equal((await crm('travel-trips',{},'  ')).statusCode,422);
 assert.equal((await crm('travel-trips',[])).statusCode,422);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_dashboard_sessions"))[0].n,0);
});

test('accounting in the CRM lists, opens, decides and pays trips, and HR records who did it',async()=>{
 await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm'");
 const flagged=await trip('flagged',true),ready=await trip('submitted',false);
 const list=await crm('travel-trips',{});
 assert.equal(list.ok,true);
 assert.deepEqual(list.trips.map(t=>t.id).sort(),[flagged,ready].sort());
 assert.equal((await crm('travel-trips',{status:'flagged'})).trips.length,1);
 const one=await crm('travel-trip',{id:flagged});
 assert.equal(one.ok,true);assert.match(one.trip.employee,/Kochakorn/);
 const rid=(await q("SELECT id FROM tbs_trip_receipts WHERE trip_id=$1",[flagged]))[0].id;
 const img=await crm('travel-receipt',{receiptId:String(rid)});
 assert.equal(img.mime,'image/png');assert.equal(Buffer.from(img.content,'base64').toString(),'png');
 assert.equal((await crm('travel-decide',{id:ready,action:'approve'})).statusCode,409);
 const dec=await crm('travel-decide',{id:flagged,action:'approve',note:'ok'});
 assert.equal(dec.ok,true);
 const row=(await q("SELECT status,decided_by FROM tbs_trips WHERE id=$1",[flagged]))[0];
 assert.equal(row.status,'approved');assert.equal(row.decided_by,'CRM · Fon Accounting');
 assert.equal((await crm('travel-mark',{id:ready,action:'paid'})).ok,true);
 assert.equal((await q("SELECT status FROM tbs_trips WHERE id=$1",[ready]))[0].status,'paid');
 const month=(await q("SELECT to_char((now() AT TIME ZONE 'Asia/Bangkok')::date,'YYYY-MM') m"))[0].m;
 const pay=await crm('travel-payout-paid',{month,userId:S});
 assert.equal(pay.ok,true);assert.equal(pay.marked,1);
 const audit=await q("SELECT action,target FROM tbs_dashboard_account_audit a JOIN tbs_dashboard_accounts d ON d.id=a.actor_id WHERE d.username='crm' AND action LIKE 'crm-%' ORDER BY a.id");
 assert.deepEqual(audit.map(a=>a.action),['crm-travel-decide-approve','crm-travel-mark-paid','crm-travel-payout-paid']);
 assert.ok(audit.every(a=>a.target.endsWith('Fon Accounting')));
 assert.equal((await q("SELECT count(*)::int n FROM tbs_dashboard_sessions"))[0].n,0);
});

test('accounting in the CRM edits, resets and emails the reimbursement form, and changes travel settings',async()=>{
 await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm'");
 const id=await trip('submitted',true);
 const f=await crm('travel-trip-form',{tripId:id});
 assert.equal(f.ok,true);assert.equal(f.tripId,id);assert.equal(f.evidence.length,1);
 const data={...f.form,nameTh:'โกชากร',rows:[{date:null,detail:'Toll',amount:'50',remark:''}]};
 const saved=await crm('travel-trip-form-save',{tripId:id,data});
 assert.equal(saved.ok,true);assert.equal(saved.form.nameTh,'โกชากร');assert.equal(saved.saved.updatedBy,'CRM · Fon Accounting');
 assert.equal((await q("SELECT updated_by FROM tbs_travel_trip_forms WHERE trip_id=$1",[id]))[0].updated_by,'CRM · Fon Accounting');
 assert.equal((await crm('travel-trip-form-email',{tripId:id,pdf:'JVBERi0'+'A'.repeat(300)})).statusCode,409);
 const s0=await crm('travel-settings');
 assert.equal(s0.ok,true);assert.ok(Array.isArray(s0.people));
 const s1=await crm('travel-settings-save',{rate:8,accountingEmail:'Acc@Example.com'});
 assert.equal(s1.ok,true);assert.equal(Number(s1.settings.rate),8);assert.equal(s1.settings.accountingEmail,'acc@example.com');
 assert.equal((await q("SELECT updated_by FROM tbs_travel_settings WHERE singleton"))[0].updated_by,'CRM · Fon Accounting');
 const sent=await crm('travel-trip-form-email',{tripId:id,pdf:'JVBERi0'+'A'.repeat(300)});
 assert.equal(sent.ok,true);assert.equal(sent.lastEmail.by,'Fon Accounting');
 assert.equal((await q("SELECT count(*)::int n FROM tbs_sync_jobs WHERE kind='email' AND payload->>'trip'=$1",[String(id)]))[0].n,1);
 assert.equal((await crm('travel-trip-form',{tripId:id})).lastEmail.by,'Fon Accounting');
 const reset=await crm('travel-trip-form-reset',{tripId:id});
 assert.equal(reset.ok,true);assert.equal(reset.saved,null);
 assert.equal((await crm('travel-access-save',{userId:S,allowed:false})).ok,true);
 assert.equal((await q("SELECT allowed FROM tbs_travel_access WHERE user_id=$1",[S]))[0].allowed,false);
 const acts=(await q("SELECT action FROM tbs_dashboard_account_audit a JOIN tbs_dashboard_accounts d ON d.id=a.actor_id WHERE d.username='crm' AND action LIKE 'crm-%' ORDER BY a.id")).map(a=>a.action);
 for(const x of ['crm-travel-trip-form-save','crm-travel-settings-save','crm-travel-trip-form-email','crm-travel-trip-form-reset','crm-travel-access-save'])assert.ok(acts.includes(x),x);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_dashboard_sessions"))[0].n,0);
});

test('turning the crm account off closes the link again and rerunning the migration keeps it as it is',async()=>{
 await db.exec(readFileSync('n8n/sql/118_crm_accounting.sql','utf8'));await db.exec(readFileSync('n8n/sql/119_crm_forms_settings.sql','utf8'));
 assert.equal((await q("SELECT role FROM tbs_dashboard_accounts WHERE username='crm'"))[0].role,'hr');
 assert.equal((await q("SELECT active FROM tbs_dashboard_accounts WHERE username='crm'"))[0].active,true);
 await q("UPDATE tbs_dashboard_accounts SET active=false WHERE username='crm'");
 assert.equal((await crm('travel-trips')).statusCode,503);
});
