import test from 'node:test';
import assert from 'node:assert/strict';
import loadTS from './load-ts.cjs';
let calls=[],who={ok:true,email:'intuon@tbs-marketing.com',name:'Alice Test',nickname:'Alice'},sent=[],reply={status:200,body:{success:true,clients:[]}};
globalThis.fetch=async(url,init)=>{sent.push({url,headers:init.headers,body:JSON.parse(init.body)});return new Response(JSON.stringify(reply.body),{status:reply.status});};
const handler=loadTS({
 '../_lib/http.js':{headerValue:()=> 'Bearer x',json:(res,status,body)=>{res.status=status;res.body=body;return res;}},
 '../_lib/lineIdentity.js':{verifyLineIdentity:async()=>'U1'},
 '../_lib/n8nClient.js':{n8nPost:async(_,b)=>{calls.push(b.operation);return b.operation==='travel-crm-who'?who:{ok:true};}},
 '../_lib/maps.js':{findPlaces:async()=>[],routeKm:async()=>5,MapsError:class extends Error{}},
 '../_lib/readReceipt.js':{readReceipt:async()=>({})},
})('api/_handlers/travel.ts').default;
const send=async body=>{calls=[];sent=[];const res={setHeader(){}};await handler({method:'POST',body},res);return res;};

test('CRM search says it is not set up until the key is added',async()=>{
 delete process.env.CEO_WEBHOOK_SECRET;delete process.env.ceowebhook;
 const r=await send({action:'crm-clients',query:'acme'});
 assert.equal(r.status,503);assert.match(r.body.error,/not set up/);assert.equal(sent.length,0);
});

test('staff search only their own CRM clients, matched by their HR work email',async()=>{
 process.env.CEO_WEBHOOK_SECRET='k-test';
 reply={status:200,body:{success:true,clients:[{leadId:4,name:'Khun A',company:'Acme',quotations:[{number:'Q2026/2005',status:'Approved'}]}]}};
 let r=await send({action:'crm-clients',query:' acme '});
 assert.equal(r.status,200);assert.equal(r.body.clients[0].quotations[0].number,'Q2026/2005');
 assert.deepEqual(calls,['travel-crm-who']);
 assert.match(sent[0].url,/\/webhook\/crm$/);assert.equal(sent[0].headers['x-ceo-webhook-secret'],'k-test');
 assert.deepEqual(sent[0].body,{op:'clients',payload:{email:'intuon@tbs-marketing.com',name:'Alice Test',nickname:'Alice',query:'acme'}});
 reply={status:404,body:{success:false}};
 r=await send({action:'crm-clients',query:''});
 assert.equal(r.status,404);assert.match(r.body.error,/CRM account/);
 reply={status:404,body:{code:404,message:'webhook not registered'}};
 r=await send({action:'crm-clients',query:''});
 assert.equal(r.status,503);assert.match(r.body.error,/not set up/);
 who={ok:false,statusCode:403,error:'Travel claims are not turned on for you.'};
 r=await send({action:'crm-clients',query:''});
 assert.equal(r.status,403);assert.equal(sent.length,0);
 who={ok:true,email:'intuon@tbs-marketing.com',name:'Alice Test',nickname:'Alice'};
});

test('a new quotation is created in the CRM once per request key',async()=>{
 reply={status:201,body:{success:true,quotationNumber:'Q2026/2013'}};
 let r=await send({action:'crm-quotation',leadId:4,clientName:'Khun A',companyName:'Acme',requestKey:'0b5c6c2e-1111-4a4a-9c9c-123456789abc'});
 assert.equal(r.status,200);assert.equal(r.body.quotationNumber,'Q2026/2013');
 assert.equal(sent[0].body.op,'quotation');assert.equal(sent[0].body.payload.requestKey,'0b5c6c2e-1111-4a4a-9c9c-123456789abc');assert.equal(sent[0].body.payload.leadId,4);
 assert.equal((await send({action:'crm-quotation',clientName:'X',requestKey:'bad key!'})).status,422);
 reply={status:403,body:{success:false}};
 r=await send({action:'crm-quotation',leadId:9,clientName:'B',requestKey:'0b5c6c2e-2222-4a4a-9c9c-123456789abc'});
 assert.equal(r.status,403);assert.match(r.body.error,/someone else/);
});
