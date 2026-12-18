import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130|131|137|138|139|140|141|142|143)_/.test(f)).sort().map(f=>f.replace('.sql',''));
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
 for(const f of ['138_route_choice','139_past_trip_routes','140_route_at_start','141_place_optional_for_fares','142_past_fares_without_place','143_road_map_key'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
 assert.equal((await q("SELECT count(*)::int n FROM pg_proc WHERE proname='tbs_trip_json_before_routes'"))[0].n,1);
 assert.equal((await go('travel-state',{})).ok,true);
});

test('live order: 138 went in before 137, and 139 keeps past-trip routes',async()=>{
 const db2=new PGlite();const q2=async(x,p=[])=>(await db2.query(x,p)).rows;
 await db2.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
 const early=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130|131)_/.test(f)).sort().map(f=>f.replace('.sql',''));
 for(const f of [...files,...early,'138_route_choice','137_backdated_trips','139_past_trip_routes','139_past_trip_routes','140_route_at_start','141_place_optional_for_fares','142_past_fares_without_place','143_road_map_key'])await db2.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
 const go2=async(operation,payload)=>(await q2('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify({accountId:S,...payload})]))[0].r;
 await q2("INSERT INTO tbs_employees(user_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,'Golf','Test','Golf','SEM','active','employee')",[S]);
 await q2("INSERT INTO tbs_travel_access(user_id,allowed) VALUES($1,true)",[S]);
 await q2('INSERT INTO tbs_travel_backdate_testers(user_id) VALUES($1)',[S]);
 await q2("UPDATE tbs_travel_settings SET office_lat=$1,office_lng=$2,car_rate=7",[office.lat,office.lng]);
 const date=(await q2("SELECT ((now() AT TIME ZONE 'Asia/Bangkok')::date-2)::text d"))[0].d;
 const stop={clientName:'Client B',dealRef:'',destLat:13.75,destLng:100.54,destLabel:'Silom'};
 const base={date,purpose:'care',mode:'car',note:'Forgot to start the trip',stops:[stop],legs:[12.6,9.1]};
 assert.equal((await go2('travel-backdate',{...base,legRoutes:[{via:'A',shortestKm:13}, null]})).statusCode,422);
 const s=await go2('travel-backdate',{...base,legRoutes:[{via:'Sukhumvit',shortestKm:11.05},{via:'Rama 4',shortestKm:9.1}]});
 assert.equal(s.ok,true);assert.equal(s.trip.backdated,true);assert.equal(s.trip.longerRoute,true);
 assert.deepEqual(s.trip.legs.map(l=>[Number(l.km),l.via,Number(l.shortestKm)]),[[12.6,'Sukhumvit',11.05],[9.1,'Rama 4',9.1]]);
});

test('the road picked at start and for the next client is kept on the stop',async()=>{
 const start=extra=>go('travel-start',{purpose:'care',mode:'car',startFrom:'office',clientName:'Client P',destLat:13.75,destLng:100.54,appointment:'10:00',...extra});
 assert.equal((await start({route:{km:10,via:'A',shortestKm:11}})).statusCode,422);
 assert.equal((await start({route:{via:'A',shortestKm:1}})).statusCode,422);
 let s=await start({route:{km:12.6,via:'Sukhumvit',shortestKm:11.05}});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.stops.map(x=>[Number(x.planKm),x.planVia,Number(x.planShortestKm)]),[[12.6,'Sukhumvit',11.05]]);
 const t=s.trip;
 s=await go('travel-arrive',{tripId:t.id,stopId:t.stops[0].id,prevPointId:t.points[0].id,lat:13.75,lng:100.54,km:12.6,route:{via:'Sukhumvit',shortestKm:11.05}});
 assert.equal(s.ok,true);
 s=await go('travel-add-stop',{tripId:t.id,clientName:'Client Q',destLat:13.8,destLng:100.6,route:{km:7.2,via:'Rama 9',shortestKm:7.2}});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.stops.map(x=>[x.clientName,x.planVia]),[['Client P','Sukhumvit'],['Client Q','Rama 9']]);
 s=await go('travel-add-stop',{tripId:t.id,clientName:'Client R',destLat:13.8,destLng:100.6});
 assert.equal(s.trip.stops.at(-1).planKm,null);
 await go('travel-cancel',{tripId:t.id});
});

test('grab and taxi trips do not need the place, car trips do',async()=>{
 const base={purpose:'care',startFrom:'office',clientName:'Client G',appointment:'10:00'};
 assert.equal((await go('travel-start',{...base,mode:'car'})).statusCode,422);
 let s=await go('travel-start',{...base,mode:'grab'});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.stops.map(x=>[x.clientName,x.lat,x.lng,x.label]),[['Client G',null,null,'']]);
 const t=s.trip;
 s=await go('travel-arrive',{tripId:t.id,stopId:t.stops[0].id,prevPointId:t.points[0].id,lat:13.75,lng:100.54,km:9.5});
 assert.equal(s.ok,true);assert.equal(s.trip.stops[0].arrivedAt!=null,true);
 s=await go('travel-add-stop',{tripId:t.id,clientName:'Client H'});
 assert.equal(s.ok,true);assert.equal(s.trip.stops[1].lat,null);
 s=await go('travel-add-stop',{tripId:t.id,clientName:'Client I',destLat:13.8,destLng:100.6,destLabel:'Somewhere'});
 assert.deepEqual([Number(s.trip.stops[2].lat),s.trip.stops[2].label],[13.8,'Somewhere']);
 await go('travel-cancel',{tripId:t.id});
 s=await go('travel-start',{...base,mode:'car',destLat:13.75,destLng:100.54});
 assert.equal(s.ok,true);
 assert.equal((await go('travel-add-stop',{tripId:s.trip.id,clientName:'Client J'})).statusCode,422);
 await go('travel-cancel',{tripId:s.trip.id});
});

test('a past grab trip does not need the place, a past car trip does',async()=>{
 const date=await ago(3);
 const base={date,purpose:'care',note:'Forgot to start the trip',stops:[{clientName:'Client K'},{clientName:'Client L',destLat:13.8,destLng:100.6,destLabel:'Ladprao'}],legs:[0,0,0]};
 assert.equal((await go('travel-backdate',{...base,mode:'car'})).statusCode,422);
 const s=await go('travel-backdate',{...base,mode:'grab'});
 assert.equal(s.ok,true);
 assert.deepEqual(s.trip.stops.map(x=>[x.clientName,x.lat==null?null:Number(x.lat),x.label]),[['Client K',null,''],['Client L',13.8,'Ladprao']]);
 await q("INSERT INTO tbs_trip_receipts(trip_id,kind,mime,content,amount) VALUES($1,'grab','image/png','\\x00',450)",[s.trip.id]);
 const f=(await q('SELECT tbs_trip_flags(t) f FROM tbs_trips t WHERE id=$1',[s.trip.id]))[0].f;
 assert.equal(f.includes('fare_high'),false);assert.equal(f.includes('backdated'),true);
 await go('travel-cancel',{tripId:s.trip.id});
});

test('the road map key reaches the app only once HR saves one',async()=>{
 let s=await go('travel-state',{});
 assert.equal(s.ok,true);assert.equal('mapKey' in s.settings,false);
 await assert.rejects(q("UPDATE tbs_travel_settings SET map_key='bad key!' WHERE singleton"));
 await q("UPDATE tbs_travel_settings SET map_key='Abc_def-123456789012345' WHERE singleton");
 s=await go('travel-state',{});
 assert.equal(s.settings.mapKey,'Abc_def-123456789012345');assert.equal(typeof s.settings.officeLat,'number');
 await q("UPDATE tbs_travel_settings SET map_key=NULL WHERE singleton");
});
