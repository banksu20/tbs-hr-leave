import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={},crmUser='Fon Accounting')=>(await q('SELECT tbs_crm_accounting($1::jsonb) r',[JSON.stringify({operation,body,crmUser})]))[0].r;
const S='U'+'8'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,82,'Golf','Test','Golf','SEM','active','employee')",[S]);
const trip=async(status)=>{
 const id=(await q("INSERT INTO tbs_trips(user_id,purpose,mode,start_from,rate,status) VALUES($1,'care','grab','office',7,$2) RETURNING id",[S,status]))[0].id;
 await q("INSERT INTO tbs_trip_stops(trip_id,seq,client_name,lat,lng) VALUES($1,1,'Client A',13.8,100.6)",[id]);
 await q("INSERT INTO tbs_trip_receipts(trip_id,kind,mime,content,amount) VALUES($1,'grab','image/png',$2,629)",[id,Buffer.from('png')]);
 return id;
};

test('the CRM deletes a trip, keeps a full copy and its receipts, and records who did it',async()=>{
 await q("UPDATE tbs_dashboard_accounts SET active=false WHERE username='crm'");
 assert.equal((await crm('travel-trip-delete',{id:1})).statusCode,503);
 await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm'");
 const keep=await trip('submitted'),gone=await trip('paid');
 assert.equal((await crm('travel-trip-delete',{id:'x'})).statusCode,422);
 assert.equal((await crm('travel-trip-delete',{id:gone},'  ')).statusCode,422);
 const r=await crm('travel-trip-delete',{id:gone});
 assert.equal(r.ok,true);assert.equal(r.deleted,gone);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_trips WHERE id=$1",[gone]))[0].n,0);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_trips WHERE id=$1",[keep]))[0].n,1);
 const copy=(await q("SELECT * FROM tbs_trips_removed WHERE trip_id=$1",[gone]))[0];
 assert.equal(copy.status,'paid');assert.equal(copy.removed_by,'CRM · Fon Accounting');assert.equal(Number(copy.total),629);
 assert.equal(copy.snapshot.stops[0].client_name,'Client A');
 assert.equal(copy.snapshot.detail.receipts.length,1);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_trip_receipts_removed WHERE trip_id=$1",[gone]))[0].n,1);
 assert.equal((await crm('travel-trip-delete',{id:gone})).statusCode,404);
 const audit=await q("SELECT target FROM tbs_dashboard_account_audit WHERE action='crm-travel-trip-delete'");
 assert.equal(audit.length,1);assert.match(audit[0].target,new RegExp('^'+gone+' · '));
 assert.equal((await crm('travel-trips',{})).trips.length,1);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_dashboard_sessions"))[0].n,0);
});
