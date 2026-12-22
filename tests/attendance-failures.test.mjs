import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
import loadTS from './load-ts.cjs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later,'146_attendance_failures','146_attendance_failures'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const emp=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify(payload)]))[0].r;
const P='U'+'7'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,81,'Ploy','Dee','Ploy','SEO','active','employee')",[P]);
const rows=()=>q('SELECT user_id,account_id,action,stage,status,reason FROM tbs_attendance_failures ORDER BY id');

test('a failed clock-in is logged with the person, stage and reason',async()=>{
 assert.equal((await emp('attendance-failed',{accountId:P,for:'in',stage:'reload',reason:'page reloaded before sending'})).ok,true);
 assert.equal((await emp('attendance-failed',{accountId:P,for:'out',stage:'server',status:'428',reason:'x'.repeat(400)})).ok,true);
 const r=await rows();
 assert.deepEqual(r[0],{user_id:P,account_id:P,action:'in',stage:'reload',status:null,reason:'page reloaded before sending'});
 assert.equal(r[1].status,428);assert.equal(r[1].reason.length,300);
});

test('bad reports are refused and normal clock-in still works the same',async()=>{
 for(const bad of [{for:'in',stage:'reload'},{accountId:P,stage:'reload'},{accountId:P,for:'in'},{accountId:P,for:'lunch',stage:'reload'},{accountId:P,for:'in',stage:'other'}])
  assert.equal((await emp('attendance-failed',bad)).statusCode,422);
 const st=await emp('attendance-state',{accountId:P});
 assert.equal(st.ok,true);assert.equal(st.eligible,false);
 assert.equal((await rows()).length,2);
});

test('one person cannot fill the log, and old entries are removed',async()=>{
 await q("INSERT INTO tbs_attendance_failures(user_id,account_id,action,stage,created_at) VALUES($1,$1,'in','photo',now()-interval '91 days')",[P]);
 for(let i=0;i<60;i++)await emp('attendance-failed',{accountId:P,for:'in',stage:'photo'});
 assert.equal((await q("SELECT count(*)::int n FROM tbs_attendance_failures WHERE created_at>now()-interval '1 day'"))[0].n,50);
 assert.equal((await q("SELECT count(*)::int n FROM tbs_attendance_failures WHERE created_at<now()-interval '90 days'"))[0].n,0);
});

let calls=[],answer={ok:true};
const handler=loadTS({
 '../_lib/http.js':{headerValue:()=>'Bearer x',json:(res,status,body)=>{res.status=status;res.body=body;return res;}},
 '../_lib/lineIdentity.js':{verifyLineIdentity:async()=>'U1'},
 '../_lib/n8nClient.js':{n8nPost:async(_,b)=>{calls.push([b.operation,b.payload]);if(b.operation==='attendance-failed')return {ok:true};if(answer instanceof Error)throw answer;return answer;}},
})('api/_handlers/attendance.ts').default;
const send=async body=>{calls=[];const res={setHeader(){}};await handler({method:'POST',body},res);return res;};
const here={lat:13.75,lng:100.5,accuracy:10,photo:'/9j/'+'A'.repeat(2000)};

test('the API logs clock-in and clock-out failures, not other actions',async()=>{
 answer={ok:true};
 let r=await send({action:'in',...here});assert.equal(r.status,200);assert.deepEqual(calls.map(c=>c[0]),['attendance-in']);
 answer={ok:false,statusCode:403,error:'Not your work-from-home day.'};
 r=await send({action:'out',...here});assert.equal(r.status,403);
 assert.deepEqual(calls[1],['attendance-failed',{accountId:'U1',for:'out',stage:'server',status:403,reason:'Not your work-from-home day.'}]);
 r=await send({action:'in',...here,photo:'not a photo'});assert.equal(r.status,422);
 assert.deepEqual(calls.map(c=>c[0]),['attendance-failed']);assert.equal(calls[0][1].reason,'photo');
 answer=Object.assign(new Error('n8n down'),{status:502});
 r=await send({action:'in',...here});assert.equal(r.status,502);assert.equal(calls[1][1].reason,'n8n down');
 answer={ok:false,statusCode:409,error:'Already asked'};
 r=await send({action:'fix',date:'2026-12-21',in:'08:30',out:'17:00',reason:'forgot'});assert.equal(r.status,409);assert.deepEqual(calls.map(c=>c[0]),['attendance-fix']);
});

test('the page can report a lost photo or location',async()=>{
 answer={ok:true};
 let r=await send({action:'failed',for:'in',stage:'reload',reason:'page reloaded before sending'});
 assert.equal(r.status,200);assert.deepEqual(calls,[['attendance-failed',{for:'in',stage:'reload',reason:'page reloaded before sending',accountId:'U1'}]]);
 r=await send({action:'failed',for:'in',stage:'server'});assert.equal(r.status,422);assert.deepEqual(calls,[]);
});
