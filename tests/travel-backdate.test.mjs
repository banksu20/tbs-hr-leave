import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130|131|137)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const S='U'+'8'.repeat(32),O='U'+'9'.repeat(32),DALE='U102590590d02874df5cac949938eb141';
const go=async(operation,payload,who=S)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify({accountId:who,...payload})]))[0].r;
const crm=async(operation,body={})=>(await q('SELECT tbs_crm_accounting($1::jsonb) r',[JSON.stringify({operation,body,crmUser:'Fon Accounting'})]))[0].r;
const ago=async n=>(await q("SELECT ((now() AT TIME ZONE 'Asia/Bangkok')::date-$1::int)::text d",[n]))[0].d;
const png=Buffer.from('89504e470d0a1a0a0000','hex').toString('base64');
const stop={clientName:'Client A',dealRef:'Q2026/00123',destLat:13.75,destLng:100.54,destLabel:'Silom'};
const claim=async(extra={},who=S)=>go('travel-backdate',{date:await ago(3),purpose:'deal',mode:'car',note:'Forgot to start the trip in LINE',stops:[stop],legs:[8.4,9.1],...extra},who);
for(const [id,n] of [[S,'Golf'],[O,'Mint'],[DALE,'Dale']]){
 await q("INSERT INTO tbs_employees(user_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,$2,'Test',$2,'SEM','active','employee')",[id,n]);
 await q("INSERT INTO tbs_travel_access(user_id,allowed) VALUES($1,true)",[id]);
}
await q("UPDATE tbs_travel_settings SET office_lat=13.737014,office_lng=100.610969,car_rate=7,motorcycle_rate=NULL");
await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm'");

test('past trips stay off for staff and the migration can run again to add Dale as the only tester',async()=>{
 assert.equal((await go('travel-state',{})).backdate.allowed,false);
 assert.equal((await claim()).statusCode,403);
 await db.exec(readFileSync('n8n/sql/137_backdated_trips.sql','utf8'));
 assert.deepEqual((await q('SELECT user_id FROM tbs_travel_backdate_testers')).map(r=>r.user_id),[DALE]);
 const s=await go('travel-state',{},DALE);
 assert.equal(s.backdate.allowed,true);assert.equal(s.backdate.to,await ago(1));assert.equal(s.backdate.from,await ago(30));
 assert.equal((await go('travel-state',{})).backdate.allowed,false);
});

test('a past trip is checked, priced by the road km, and always goes to accounting for review',async()=>{
 await q('INSERT INTO tbs_travel_backdate_testers(user_id) VALUES($1)',[S]);
 assert.equal((await claim({date:await ago(0)})).statusCode,422);
 assert.equal((await claim({date:await ago(31)})).statusCode,422);
 assert.equal((await claim({date:'2026-02-30'})).statusCode,422);
 assert.equal((await claim({note:'late'})).statusCode,422);
 assert.equal((await claim({legs:[8.4]})).statusCode,422);
 assert.equal((await claim({stops:[{...stop,destLat:'x'}]})).statusCode,422);
 assert.equal((await claim({mode:'motorcycle'})).statusCode,422);
 const s=await claim({date:await ago(30),stops:[stop,{...stop,clientName:'Client B',dealRef:''}],legs:[8.4,3.25,9.1]});
 assert.equal(s.ok,true);
 const t=s.trip;
 assert.equal(t.backdated,true);assert.equal(t.status,'open');assert.equal(t.date,await ago(30));assert.equal(t.lateNote,'Forgot to start the trip in LINE');
 assert.deepEqual(t.clients,['Client A','Client B']);assert.equal(Number(t.km),20.75);assert.equal(Number(t.kmAmount),145.25);
 assert.deepEqual(t.points.map(p=>p.kind),['start_office','arrive','arrive','return_office']);
 assert.equal(t.dealRef,'Q2026/00123');assert.deepEqual(t.evidence,[]);
 assert.equal((await go('travel-start',{purpose:'care',mode:'car',startFrom:'office',clientName:'X',destLat:13.7,destLng:100.5,appointment:'10:00'})).statusCode,409);
 assert.equal((await claim()).statusCode,409);
 for(const op of ['travel-arrive','travel-return','travel-add-stop'])assert.match((await go(op,{tripId:t.id,stopId:t.stops[0].id,prevPointId:1,lat:13.7,lng:100.5,km:1,clientName:'C',destLat:13.7,destLng:100.5})).error,/past trip/);
 assert.equal((await go('travel-receipt-add',{tripId:t.id,kind:'toll',mime:'image/png',content:png,amount:'50',readDate:await ago(30)})).ok,true);
 const e1=await go('travel-evidence-add',{tripId:t.id,mime:'image/png',content:png});
 assert.equal(e1.trip.evidence.length,1);
 const id=e1.trip.evidence[0].id;
 assert.equal((await go('travel-receipt-image',{receiptId:id})).content,png);
 assert.equal((await go('travel-receipt-image',{receiptId:id},O)).statusCode,404);
 assert.equal((await crm('travel-receipt',{receiptId:id})).content,png);
 for(let i=0;i<4;i++)await go('travel-evidence-add',{tripId:t.id,mime:'image/png',content:png});
 assert.equal((await go('travel-evidence-add',{tripId:t.id,mime:'image/png',content:png})).statusCode,422);
 assert.equal((await go('travel-evidence-remove',{tripId:t.id,evidenceId:id})).trip.evidence.length,4);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_trip_evidence_removed'))[0].n,1);
 const done=await go('travel-submit',{tripId:t.id});
 assert.equal(done.submitted.status,'flagged');assert.deepEqual(done.submitted.flags,['backdated']);
 assert.equal(Number(done.submitted.total),195.25);
 assert.equal((await go('travel-evidence-add',{tripId:t.id,mime:'image/png',content:png})).statusCode,409);
 const view=await crm('travel-trip',{id:t.id});
 assert.equal(view.trip.backdated,true);assert.equal(view.trip.evidence.length,4);assert.equal(view.trip.lateNote,'Forgot to start the trip in LINE');
 assert.equal((await crm('travel-decide',{id:t.id,action:'approve',note:''})).trip.status,'approved');
 assert.equal((await q("SELECT tbs_trip_flag_text('backdated') x"))[0].x,'เบิกย้อนหลัง / Backdated');
});

test('opening past trips to everyone lets any travel claimer use it, and live trips keep their own flags',async()=>{
 await q('UPDATE tbs_travel_settings SET backdate_open=true');
 const s=await claim({mode:'grab',purpose:'care',stops:[{...stop,dealRef:''}]},O);
 assert.equal(s.ok,true);assert.equal(Number(s.trip.kmAmount),0);assert.equal(s.trip.dealRef,null);
 assert.equal((await go('travel-cancel',{tripId:s.trip.id},O)).trip,null);
 const live=(await q("INSERT INTO tbs_trips(user_id,purpose,mode,start_from,rate,status) VALUES($1,'care','car','office',7,'open') RETURNING *",[O]))[0];
 const flags=(await q('SELECT tbs_trip_flags(t) f FROM tbs_trips t WHERE id=$1',[live.id]))[0].f;
 assert.ok(flags.includes('no_checkin'));assert.ok(!flags.includes('backdated'));
 await q('UPDATE tbs_travel_settings SET backdate_open=false');
});
