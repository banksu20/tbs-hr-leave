import test from 'node:test';import assert from 'node:assert/strict';import loadTS from './load-ts.cjs';
let calls=[],headers={};
const handler=loadTS({
 '../_lib/http.js':{headerValue:(_,name)=>headers[name],json:(res,status,body)=>{res.status=status;res.body=body;return res;}},
 '../_lib/lineIdentity.js':{verifyLineIdentity:async(a)=>{if(a!=='Bearer ok')throw new Error('no');return 'U1';}},
 '../_lib/n8nClient.js':{n8nPost:async(_,b)=>{calls.push([b.operation,b.payload]);return {ok:true,open:true};}},
})('api/_handlers/office.ts').default;
const send=async(method,body)=>{calls=[];const res={setHeader(){}};await handler({method,body},res);return res;};
const pic='/9j/'+'A'.repeat(2000);

test('the office API passes the phone network address from Vercel and needs LINE sign-in',async()=>{
 headers={authorization:'Bearer ok','x-forwarded-for':'203.0.113.7, 10.0.0.1'};
 let r=await send('GET');assert.equal(r.status,200);assert.deepEqual(calls,[['office-state',{accountId:'U1',ip:'203.0.113.7'}]]);
 r=await send('POST',{action:'in',photo:pic});assert.equal(r.status,200);assert.deepEqual(calls[0],['office-in',{photo:pic,accountId:'U1',ip:'203.0.113.7'}]);
 r=await send('POST',{action:'in',photo:pic,ip:'1.2.3.4'});assert.equal(calls[0][1].ip,'203.0.113.7');
 r=await send('POST',{action:'in',photo:'nope'});assert.equal(r.status,422);assert.deepEqual(calls,[]);
 r=await send('POST',{action:'fix'});assert.equal(r.status,422);
 headers={authorization:'Bearer bad'};r=await send('GET');assert.equal(r.status,401);assert.deepEqual(calls,[]);
});
