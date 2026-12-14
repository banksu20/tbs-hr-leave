import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','121_crm_hr','123_crm_people_sop','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','127_assessments'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const emp=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify(payload)]))[0].r;
const crm=async(operation,body={},crmRole='hr')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser:'HR',crmRole,body})]))[0].r;
const P='U'+'4'.repeat(32),X='U'+'6'.repeat(32);
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
await q(`INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES
 ($1,91,'Ploy','Dee','Ploy','SEO','active','employee'),($2,93,'Other','One','Oh','Sales','active','employee')`,[P,X]);
const items=async()=>(await q('SELECT n,domain,keyed FROM tbs_bigfive_items ORDER BY n'));

test('the published 60 items are seeded, 12 S1 and 6 A5',async()=>{
 const it=await items();
 assert.equal(it.length,60);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_bigfive_items WHERE sub='S1'"))[0].c,12);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_bigfive_items WHERE sub='A5'"))[0].c,6);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_via_strengths"))[0].c,24);
});

test('off until HR turns it on, except for testers',async()=>{
 assert.equal((await emp('assess-state',{accountId:P})).access,false);
 assert.equal((await emp('assess-consent',{accountId:P})).statusCode,403);
 await q('INSERT INTO tbs_voice_testers(user_id) VALUES($1)',[P]);
 assert.equal((await emp('assess-state',{accountId:P})).access,true);
});

test('consent comes first, then 60 answers give 5 scores',async()=>{
 let s=await emp('assess-state',{accountId:P});
 assert.equal(s.consent,null);assert.equal(s.items,null);
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:{}})).statusCode,409);
 s=await emp('assess-consent',{accountId:P});
 assert.ok(s.consent.givenAt);assert.equal(s.items.length,60);
 const it=await items();
 const half=Object.fromEntries(it.slice(0,59).map(i=>[i.n,3]));
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:half})).statusCode,422);
 const bad={...half,[it[59].n]:6};
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:bad})).statusCode,422);
 const high=Object.fromEntries(it.map(i=>[i.n,i.keyed===1?5:1]));
 s=await emp('assess-bigfive',{accountId:P,answers:high});
 assert.deepEqual(Object.keys(s.bigfive.scores).sort(),['A','C','E','O','S']);
 assert.ok(Object.values(s.bigfive.scores).every(v=>Number(v)===5));
 assert.equal(s.items,null);
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:high})).statusCode,409);
});

test('VIA top 5 must be 5 different known strengths',async()=>{
 assert.equal((await emp('assess-via',{accountId:P,top5:['zest','zest','hope','humor','love']})).statusCode,422);
 assert.equal((await emp('assess-via',{accountId:P,top5:['zest','hope','humor','love','nope']})).statusCode,422);
 const s=await emp('assess-via',{accountId:P,top5:['zest','hope','humor','love','kindness']});
 assert.deepEqual(s.via.top5,['zest','hope','humor','love','kindness']);
});

test('only the CRM hr role sees results, and HR can reset or delete',async()=>{
 assert.equal((await crm('assess-overview',{},'admin')).statusCode,403);
 const o=await crm('assess-overview');
 const me=o.people.find(p=>p.id===P);
 assert.equal(Number(me.bigfive.S),5);assert.equal(me.via.length,5);
 assert.equal(o.people.find(p=>p.id===X).consentAt,null);
 await crm('assess-reset',{userId:P});
 assert.equal((await crm('assess-overview')).people.find(p=>p.id===P).bigfive,null);
 assert.ok((await emp('assess-state',{accountId:P})).items.length===60);
 assert.equal((await crm('assess-settings-save',{enabled:true})).enabled,true);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_dashboard_account_audit WHERE action LIKE 'crm-assess-%'"))[0].c,2);
});

test('withdrawing or leaving deletes everything',async()=>{
 await emp('assess-via',{accountId:P,top5:['zest','hope','humor','love','kindness']});
 let s=await emp('assess-withdraw',{accountId:P});
 assert.equal(s.consent,null);assert.equal(s.via,null);
 await emp('assess-consent',{accountId:X});
 await emp('assess-via',{accountId:X,top5:['zest','hope','humor','love','kindness']});
 await q("UPDATE tbs_employees SET status='inactive' WHERE user_id=$1",[X]);
 assert.equal((await q('SELECT count(*)::int c FROM tbs_via_results WHERE user_id=$1',[X]))[0].c,0);
 assert.equal((await q('SELECT count(*)::int c FROM tbs_assess_consent WHERE user_id=$1',[X]))[0].c,0);
});

test('other CRM operations still pass through',async()=>{
 assert.equal((await crm('matrix-overview',{},'admin')).statusCode,403);
 assert.equal((await crm('matrix-overview')).ok,true);
});
