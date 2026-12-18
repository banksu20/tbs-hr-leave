import test from 'node:test';
import assert from 'node:assert/strict';
import loadTS from './load-ts.cjs';
let calls=[],routes=[],last=null,state;
const office={lat:13.737014,lng:100.610969};
const handler=loadTS({
 '../_lib/http.js':{headerValue:()=> 'Bearer x',json:(res,status,body)=>{res.status=status;res.body=body;return res;}},
 '../_lib/lineIdentity.js':{verifyLineIdentity:async()=>'U1'},
 '../_lib/n8nClient.js':{n8nPost:async(_,b)=>{calls.push(b.operation);last=b.payload;return b.operation==='travel-state'?state:{ok:true};}},
 '../_lib/maps.js':{findPlaces:async()=>[],routeKm:async(from,to)=>{routes.push([from,to]);return routes.length*1.5;},routeOptions:async(from,to)=>{routes.push([from,to]);return [{km:routes.length*1.5,via:'Road '+routes.length}];},MapsError:class extends Error{}},
 '../_lib/readReceipt.js':{readReceipt:async()=>({})},
})('api/_handlers/travel.ts').default;
const send=async body=>{calls=[];routes=[];last=null;const res={setHeader(){}};await handler({method:'POST',body},res);return res;};
const a={clientName:'A',destLat:13.75,destLng:100.54},b={clientName:'B',dealRef:'Q2026/00001',destLat:13.8,destLng:100.6};
const body={action:'backdate',date:'2026-12-10',purpose:'deal',mode:'car',note:'Forgot to start the trip',stops:[a,b]};

test('a past trip measures office → each client → office by road and sends the km',async()=>{
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:null,backdate:{allowed:true}};
 const r=await send(body);
 assert.equal(r.status,200);assert.deepEqual(calls,['travel-state','travel-backdate']);
 assert.deepEqual(routes.map(([f,t])=>[f.lat,t.lat]),[[office.lat,13.75],[13.75,13.8],[13.8,office.lat]]);
 assert.deepEqual(last.legs,[1.5,3,4.5]);assert.deepEqual(last.legRoutes,[{via:'Road 1',shortestKm:1.5},{via:'Road 2',shortestKm:3},{via:'Road 3',shortestKm:4.5}]);assert.equal(last.routes,undefined);assert.equal(last.accountId,'U1');assert.equal(last.stops[0].dealRef,'');
});

test('no Google calls when past trips are off, a trip is open, or the form is incomplete',async()=>{
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:null,backdate:{allowed:false}};
 let r=await send(body);assert.equal(r.status,403);assert.equal(routes.length,0);
 state={ok:true,settings:{officeLat:office.lat,officeLng:office.lng},trip:{id:3,points:[]},backdate:{allowed:true}};
 r=await send(body);assert.equal(r.status,409);assert.equal(routes.length,0);
 for(const bad of [{note:'late'},{stops:[]},{date:'10/12/2026'},{stops:Array(11).fill(a)}]){
  r=await send({...body,...bad});assert.equal(r.status,422);assert.deepEqual(calls,[]);
 }
});

test('evidence files are checked before they are saved',async()=>{
 let r=await send({action:'evidence-add',tripId:4,mime:'image/png',content:Buffer.from('not a png file').toString('base64')});
 assert.equal(r.status,422);assert.deepEqual(calls,[]);
 r=await send({action:'evidence-add',tripId:4,mime:'image/png',content:Buffer.from('89504e470d0a1a0a00000000','hex').toString('base64')});
 assert.equal(r.status,200);assert.deepEqual(calls,['travel-evidence-add']);
 r=await send({action:'evidence-remove',tripId:4,evidenceId:'5b1c1d1e-0000-4000-8000-000000000000'});
 assert.equal(r.status,200);assert.deepEqual(calls,['travel-evidence-remove']);
});
