import test from 'node:test';
import assert from 'node:assert/strict';
import loadTS from './load-ts.cjs';
process.env.CEO_WEBHOOK_SECRET='test-secret';
let calls=[],google=0,last=null,state;
const office={lat:13.737014,lng:100.610969},client={lat:13.7466,lng:100.5393};
const options=[{km:14.2,via:'Expressway'},{km:11.05,via:'Rama 4'},{km:12.6,via:'Sukhumvit'}].sort((a,b)=>a.km-b.km);
let lists=[];
const handler=loadTS({
 '../_lib/http.js':{headerValue:()=> 'Bearer x',json:(res,status,body)=>{res.status=status;res.body=body;return res;}},
 '../_lib/lineIdentity.js':{verifyLineIdentity:async()=>'U1'},
 '../_lib/n8nClient.js':{n8nPost:async(_,b)=>{calls.push(b.operation);if(b.operation!=='travel-state')last=b.payload;return b.operation==='travel-state'?state:{ok:true};}},
 '../_lib/maps.js':{findPlaces:async()=>[],routeKm:async()=>{google++;return 9;},routeOptions:async()=>{google++;return lists.shift()??options;},MapsError:class extends Error{}},
 '../_lib/readReceipt.js':{readReceipt:async()=>({})},
})('api/_handlers/travel.ts').default;
const send=async body=>{calls=[];google=0;last=null;const res={setHeader(){}};await handler({method:'POST',body},res);return res;};
const trip=mode=>({ok:true,settings:{officeLat:office.lat,officeLng:office.lng,radius:200},trip:{id:7,mode,points:[{id:1,kind:'start_office',lat:office.lat,lng:office.lng}],stops:[{id:3,lat:client.lat,lng:client.lng}]}});
const arrive={action:'arrive',tripId:7,stopId:3,prevPointId:1,lat:client.lat,lng:client.lng,accuracy:20};

test('a car check-in with several roads asks the driver first and saves nothing',async()=>{
 state=trip('car');
 const r=await send(arrive);
 assert.equal(r.status,200);assert.deepEqual(calls,['travel-state']);assert.equal(google,1);
 const o=r.body.routeChoice.options;
 assert.deepEqual(o.map(x=>[x.km,x.via,x.shortest,x.shortestKm]),[[11.05,'Rama 4',true,11.05],[12.6,'Sukhumvit',false,11.05],[14.2,'Expressway',false,11.05]]);
 assert.equal(r.body.trip.id,7);
});

test('the chosen road is paid without asking Google again, and a changed pick is not trusted',async()=>{
 state=trip('motorcycle');
 const o=(await send(arrive)).body.routeChoice.options;
 let r=await send({...arrive,route:o[2]});
 assert.equal(r.status,200);assert.equal(google,0);assert.deepEqual(calls,['travel-state','travel-arrive']);
 assert.equal(last.km,14.2);assert.deepEqual(last.route,{via:'Expressway',shortestKm:11.05});
 r=await send({...arrive,route:{...o[0],km:30}});
 assert.equal(google,1);assert.deepEqual(calls,['travel-state']);assert.ok(r.body.routeChoice);
 r=await send({...arrive,lat:client.lat+0.001,route:o[2]});
 assert.equal(google,1);assert.ok(r.body.routeChoice);
 r=await send({...arrive,route:{...o[1],shortestKm:12.6,sig:o[1].sig}});
 assert.ok(r.body.routeChoice);
 const back={action:'return',tripId:7,prevPointId:1,lat:office.lat,lng:office.lng,accuracy:10};
 r=await send({...back,route:o[2]});
 assert.ok(r.body.routeChoice);assert.equal(last,null);
});

test('one road saves straight away, and grab keeps the single Google road',async()=>{
 state=trip('car');lists=[[{km:8.3,via:'Rama 9'}]];
 let r=await send(arrive);
 assert.equal(r.status,200);assert.deepEqual(calls,['travel-state','travel-arrive']);
 assert.equal(last.km,8.3);assert.deepEqual(last.route,{via:'Rama 9',shortestKm:8.3});
 state=trip('grab');
 r=await send(arrive);
 assert.deepEqual(calls,['travel-state','travel-arrive']);assert.equal(last.km,9);assert.equal(last.route,undefined);
});

test('a past car trip shows the roads for every leg, then saves the picks',async()=>{
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:null,backdate:{allowed:true}};
 const body={action:'backdate',date:'2026-12-10',purpose:'care',mode:'car',note:'Forgot to start the trip',stops:[{clientName:'A',destLat:client.lat,destLng:client.lng}]};
 lists=[options,[{km:10.5,via:'Rama 4'}]];
 let r=await send(body);
 assert.deepEqual(calls,['travel-state']);assert.equal(google,2);
 const legs=r.body.routeChoice.legs;
 assert.deepEqual(legs.map(l=>l.options.length),[3,1]);
 r=await send({...body,routes:[legs[0].options[1],legs[1].options[0]]});
 assert.equal(google,0);assert.deepEqual(calls,['travel-state','travel-backdate']);
 assert.deepEqual(last.legs,[12.6,10.5]);assert.deepEqual(last.legRoutes,[{via:'Sukhumvit',shortestKm:11.05},{via:'Rama 4',shortestKm:10.5}]);assert.equal(last.routes,undefined);
 r=await send({...body,routes:[legs[1].options[0],legs[0].options[1]]});
 assert.ok(r.body.routeChoice);assert.equal(last,null);
 lists=[];
 r=await send({...body,stops:[{clientName:'A',destLat:13.8,destLng:100.6}],routes:[legs[0].options[1],legs[1].options[0]]});
 assert.ok(r.body.routeChoice);
});

test('a car trip asks for the road at start, and check-in pays the planned road without asking again',async()=>{
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng,radius:200},trip:null};
 const body={action:'start',purpose:'care',mode:'car',startFrom:'office',clientName:'A',destLat:client.lat,destLng:client.lng,appointment:'10:00'};
 let r=await send(body);
 assert.deepEqual(calls,['travel-state']);assert.equal(google,1);
 const o=r.body.routeChoice.options;assert.equal(o.length,3);
 r=await send({...body,route:o[1]});
 assert.equal(google,0);assert.deepEqual(calls,['travel-state','travel-start']);
 assert.deepEqual(last.route,{km:12.6,via:'Sukhumvit',shortestKm:11.05});
 r=await send({...body,startFrom:'home',lat:13.8,lng:100.6,route:o[1]});
 assert.ok(r.body.routeChoice);
 state={...trip('car')};state.trip.stops=[{id:3,lat:client.lat,lng:client.lng,planKm:'12.60',planVia:'Sukhumvit',planShortestKm:'11.05'}];
 r=await send(arrive);
 assert.equal(google,0);assert.deepEqual(calls,['travel-state','travel-arrive']);
 assert.equal(last.km,12.6);assert.deepEqual(last.route,{via:'Sukhumvit',shortestKm:11.05});
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:null};
 r=await send({...body,mode:'grab'});
 assert.equal(google,0);assert.deepEqual(calls,['travel-start']);assert.equal(last.route,undefined);
});

test('adding the next client asks for the road from where you are',async()=>{
 state=trip('car');
 const body={action:'add-stop',tripId:7,clientName:'B',destLat:13.8,destLng:100.6};
 let r=await send(body);
 assert.equal(google,1);const o=r.body.routeChoice.options;
 r=await send({...body,route:o[2]});
 assert.equal(google,0);assert.deepEqual(calls,['travel-state','travel-add-stop']);assert.equal(last.route.km,14.2);
 r=await send({...body,tripId:8,route:o[2]});
 assert.equal(google,0);assert.deepEqual(calls,['travel-state','travel-add-stop']);assert.equal(last.route,undefined);
});

test('the place is optional for grab and taxi only',async()=>{
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:null};
 const body={action:'start',purpose:'care',mode:'grab',startFrom:'office',clientName:'A',appointment:'10:00'};
 let r=await send(body);
 assert.deepEqual(calls,['travel-start']);assert.equal(google,0);assert.equal(last.destLat,undefined);
 r=await send({...body,mode:'car'});
 assert.equal(r.status,422);assert.deepEqual(calls,[]);
 state=trip('grab');
 r=await send({action:'add-stop',tripId:7,clientName:'B'});
 assert.deepEqual(calls,['travel-state','travel-add-stop']);assert.equal(google,0);
 state=trip('car');
 r=await send({action:'add-stop',tripId:7,clientName:'B'});
 assert.equal(r.status,422);assert.deepEqual(calls,['travel-state']);
 state=trip('grab');state.trip.stops=[{id:3,lat:null,lng:null}];
 r=await send({...arrive,lat:13.9,lng:100.9});
 assert.deepEqual(calls,['travel-state','travel-arrive']);
 r=await send({action:'arrive',tripId:7,stopId:3,prevPointId:1,manualReason:'GPS not working here'});
 assert.equal(r.status,422);assert.deepEqual(calls,['travel-state']);
});

test('a past grab trip can skip the place, a past car trip cannot',async()=>{
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:null,backdate:{allowed:true}};
 const body={action:'backdate',date:'2026-12-10',purpose:'care',mode:'grab',note:'Forgot to start the trip',stops:[{clientName:'A'},{clientName:'B',destLat:client.lat,destLng:client.lng}]};
 let r=await send(body);
 assert.deepEqual(calls,['travel-state','travel-backdate']);
 assert.deepEqual(last.legs,[0,0,9]);assert.equal(google,1);
 r=await send({...body,mode:'car'});
 assert.equal(r.status,422);assert.deepEqual(calls,['travel-state']);
});

test('road shapes reach the app but are not part of the signed pick',async()=>{
 state=trip('car');lists=[[{km:11.05,via:'Rama 4',line:'_p~iF~ps|U'},{km:12.6,via:'Sukhumvit'}]];
 let r=await send(arrive);
 const o=r.body.routeChoice.options;
 assert.equal(o[0].line,'_p~iF~ps|U');assert.equal(o[1].line,undefined);
 r=await send({...arrive,route:o[0]});
 assert.deepEqual(calls,['travel-state','travel-arrive']);assert.equal(last.km,11.05);assert.equal(last.route.line,undefined);
});
