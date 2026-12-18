import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130|131|137|138)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const S='U'+'8'.repeat(32);
const go=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify({accountId:S,...payload})]))[0].r;
const crm=async(operation,body={})=>(await q('SELECT tbs_crm_accounting($1::jsonb) r',[JSON.stringify({operation,body,crmUser:'Fon Accounting'})]))[0].r;
const ago=async n=>(await q("SELECT ((now() AT TIME ZONE 'Asia/Bangkok')::date-$1::int)::text d",[n]))[0].d;
const office={lat:13.737014,lng:100.610969};
await q("INSERT INTO tbs_employees(user_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,'Golf','Test','Golf','SEM','active','employee')",[S]);
await q("INSERT INTO tbs_travel_access(user_id,allowed) VALUES($1,true)",[S]);
await q('INSERT INTO tbs_travel_backdate_testers(user_id) VALUES($1)',[S]);
await q("UPDATE tbs_travel_settings SET office_lat=$1,office_lng=$2,car_rate=7,motorcycle_rate=NULL",[office.lat,office.lng]);
await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm'");
assert.equal((await go('travel-payee-save',{nameTh:'กชกร ทดสอบ',nameEn:'Kochakorn Test',position:'Sales',idNo:'1-1020-02406-94-1',bank:'กสิกรไทย',account:'041-1-64428-6'})).ok,true);

test('a check-in pays the route the driver chose and keeps the shortest km for accounting',async()=>{
 let s=await go('travel-start',{purpose:'care',mode:'car',startFrom:'office',clientName:'Client A',destLat:13.75,destLng:100.54,appointment:'10:00'});
 const t=s.trip;
 const arrive=extra=>go('travel-arrive',{tripId:t.id,stopId:t.stops[0].id,prevPointId:t.points[0].id,lat:13.75,lng:100.54,km:12.4,...extra});
 assert.equal((await arrive({route:{via:'Expressway',shortestKm:13}})).statusCode,422);
 assert.equal((await arrive({route:{via:'x'.repeat(121),shortestKm:10}})).statusCode,422);
 assert.equal((await arrive({route:{via:'Rama 4'}})).statusCode,422);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_trip_legs WHERE trip_id=$1',[t.id]))[0].n,0);
 s=await arrive({route:{via:'Expressway',shortestKm:10.2}});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.legs.map(l=>[Number(l.km),Number(l.amount),l.via,Number(l.shortestKm)]),[[12.4,86.8,'Expressway',10.2]]);
 assert.equal(s.trip.longerRoute,true);
 s=await go('travel-return',{tripId:t.id,prevPointId:s.trip.points.at(-1).id,lat:office.lat,lng:office.lng,km:9.9});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.legs.map(l=>[l.via,l.shortestKm]),[['Expressway',10.2],[null,null]]);
 const done=await go('travel-submit',{tripId:t.id});
 assert.equal(Number(done.submitted.total),156.1);assert.equal(done.submitted.longerRoute,true);
 assert.ok(!done.submitted.flags.includes('longer_route'));
 const view=await crm('travel-trip',{id:t.id});
 assert.equal(view.trip.legs[0].via,'Expressway');assert.equal(Number(view.trip.legs[0].shortestKm),10.2);assert.equal(view.trip.longerRoute,true);
 const list=await crm('travel-trips',{});
 assert.equal(list.trips.find(x=>x.id===t.id).longerRoute,true);
});

test('a past trip records each chosen route, and the shortest pick is not marked longer',async()=>{
 const stop={clientName:'Client B',dealRef:'',destLat:13.75,destLng:100.54,destLabel:'Silom'};
 const claim=extra=>go('travel-backdate',{date:'',purpose:'care',mode:'car',note:'Forgot to start the trip',stops:[stop],legs:[8.4,9.1],...extra});
 const date=await ago(2);
 assert.equal((await claim({date,legRoutes:[{via:'A',shortestKm:8.4}]})).statusCode,422);
 assert.equal((await claim({date,legRoutes:[{via:'A',shortestKm:9}, null]})).statusCode,422);
 const s=await claim({date,legRoutes:[{via:'Sukhumvit',shortestKm:8.4},null]});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.legs.map(l=>[Number(l.km),l.via,l.shortestKm==null?null:Number(l.shortestKm)]),[[8.4,'Sukhumvit',8.4],[9.1,null,null]]);
 assert.equal(s.trip.longerRoute,false);assert.equal(Number(s.trip.kmAmount),122.5);
 await go('travel-cancel',{tripId:s.trip.id});
 const old=await claim({date});
 assert.equal(old.ok,true);assert.deepEqual(old.trip.legs.map(l=>l.via),[null,null]);
 await go('travel-cancel',{tripId:old.trip.id});
});

test('the migration can run again',async()=>{
 await db.exec(readFileSync('n8n/sql/138_route_choice.sql','utf8'));
 assert.equal((await q("SELECT count(*)::int n FROM pg_proc WHERE proname='tbs_trip_json_before_routes'"))[0].n,1);
 assert.equal((await go('travel-state',{})).ok,true);
});
