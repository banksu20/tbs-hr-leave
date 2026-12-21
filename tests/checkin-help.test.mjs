import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130|131|137|138|139|140|141|142|143|145)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const S='U'+'8'.repeat(32),office={lat:13.737014,lng:100.610969};
const go=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify({accountId:S,...payload})]))[0].r;
const remind=async at=>(await q("SELECT tbs_travel_checkin_reminder(((now() AT TIME ZONE 'Asia/Bangkok')::date+$1::time) AT TIME ZONE 'Asia/Bangkok') n",[at]))[0].n;
const sent=async()=>(await q("SELECT payload#>>'{messages,0,text}' t FROM tbs_sync_jobs WHERE kind='line' AND payload#>>'{messages,0,text}' LIKE '%arrived%'")).map(x=>x.t);
await q("INSERT INTO tbs_employees(user_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,'Golf','Test','Golf','SEM','active','employee')",[S]);
await q("INSERT INTO tbs_travel_access(user_id,allowed) VALUES($1,true)",[S]);
await q("UPDATE tbs_travel_settings SET office_lat=$1,office_lng=$2,car_rate=7",[office.lat,office.lng]);
assert.equal((await go('travel-payee-save',{nameTh:'กชกร ทดสอบ',nameEn:'Kochakorn Test',position:'Sales',idNo:'1-1020-02406-94-1',bank:'กสิกรไทย',account:'041-1-64428-6'})).ok,true);
const start=async()=>{const s=await go('travel-start',{purpose:'care',mode:'car',startFrom:'office',clientName:'Client A',destLat:13.75,destLng:100.54,appointment:'14:00'});
 assert.equal(s.ok,true);await q("UPDATE tbs_trip_points SET recorded_at=((now() AT TIME ZONE 'Asia/Bangkok')::date+time '13:00') AT TIME ZONE 'Asia/Bangkok' WHERE trip_id=$1",[s.trip.id]);return s.trip;};
const receipt=(tripId,amount,readAmount,n)=>go('travel-receipt-add',{tripId,kind:'toll',mime:'image/jpeg',content:Buffer.from('receipt number '+n).toString('base64'),amount,readAmount});

test('the reminder is off until launch, then goes once, an hour after the appointment',async()=>{
 const t=await start();
 assert.equal(await remind('15:30'),0);assert.deepEqual(await sent(),[]);
 await q('UPDATE tbs_travel_settings SET checkin_reminder=true');
 assert.equal(await remind('14:59'),0);
 assert.equal(await remind('21:00'),0);
 assert.equal(await remind('15:00'),1);
 assert.equal(await remind('16:00'),0);
 const m=await sent();assert.equal(m.length,1);assert.match(m[0],/Client A/);assert.match(m[0],/liff\.line\.me/);
 await go('travel-cancel',{tripId:t.id});
});

test('nobody is reminded after checking in',async()=>{
 const t=await start();
 assert.equal((await go('travel-arrive',{tripId:t.id,stopId:t.stops[0].id,prevPointId:t.points[0].id,lat:13.75,lng:100.54,accuracy:10,km:12})).ok,true);
 assert.equal(await remind('16:00'),0);
 await go('travel-cancel',{tripId:t.id});
});

test('checking in past a wrong pin is flagged as far, not as without GPS',async()=>{
 const far=await start();
 let s=await go('travel-arrive',{tripId:far.id,stopId:far.stops[0].id,prevPointId:far.points[0].id,lat:13.78,lng:100.54,accuracy:12,km:15,manualReason:'The map pin was wrong'});
 assert.equal(s.ok,true);
 let f=(await go('travel-submit',{tripId:far.id})).submitted.flags;
 assert.ok(f.includes('far_from_client'));assert.ok(!f.includes('gps_manual'));
 const left=await start();
 await go('travel-arrive',{tripId:left.id,stopId:left.stops[0].id,prevPointId:left.points[0].id,lat:13.75,lng:100.54,km:12,manualReason:'Forgot to tap there'});
 f=(await go('travel-submit',{tripId:left.id})).submitted.flags;
 assert.ok(f.includes('gps_manual'));
});

test('an amount that differs from the photo is flagged; a match or an unreadable photo is not',async()=>{
 const run=async(amount,read,n)=>{const t=await start();assert.equal((await receipt(t.id,amount,read,n)).ok,true);return (await go('travel-submit',{tripId:t.id})).submitted;};
 const bad=await run('190','50',1);
 assert.ok(bad.flags.includes('receipt_amount'));assert.equal(bad.status,'flagged');
 assert.ok(!(await run('50','50.00',2)).flags.includes('receipt_amount'));
 assert.ok(!(await run('50','',3)).flags.includes('receipt_amount'));
 assert.match((await q("SELECT tbs_trip_flag_text('receipt_amount') t"))[0].t,/photo/);
 assert.match((await q("SELECT tbs_trip_flag_text('gps_weak') t"))[0].t,/Weak GPS/);
});

test('the queue still works and the migration can run again',async()=>{
 await db.exec(readFileSync('n8n/sql/145_checkin_help.sql','utf8'));
 assert.equal((await q('SELECT checkin_reminder c FROM tbs_travel_settings'))[0].c,true);
 await q("SELECT * FROM tbs_claim_line_batch('line')");
 assert.equal((await go('travel-state',{})).ok,true);
});
