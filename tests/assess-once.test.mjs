import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','121_crm_hr','123_crm_people_sop','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','132_voice_delete','133_bigfive_english','134_bigfive_once','134_bigfive_once'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const emp=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify(payload)]))[0].r;
const crm=async(operation,body={})=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser:'HR',crmRole:'hr',body})]))[0].r;
const P='U'+'8'.repeat(32);
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,95,'Mai','Dee','Mai','SEO','active','employee')",[P]);
await q('INSERT INTO tbs_voice_testers(user_id) VALUES($1) ON CONFLICT DO NOTHING',[P]);
const all=(n,v)=>Object.fromEntries(Array.from({length:n},(_,i)=>[String(i+1),typeof v==='function'?v(i+1):v]));
const bf=async v=>Object.fromEntries((await q('SELECT n FROM tbs_bigfive_items')).map(r=>[String(r.n),v]));
const signs=async()=>Object.fromEntries((await q('SELECT n,scale,sign FROM tbs_oejts_items')).map(r=>[r.n,r]));

test('OEJTS has the 32 published items, 8 per letter, and all 3s score 24',async()=>{
 const r=await q('SELECT scale,count(*)::int c FROM tbs_oejts_items GROUP BY scale ORDER BY scale');
 assert.deepEqual(r.map(x=>[x.scale,x.c]),[['FT',8],['IE',8],['JP',8],['SN',8]]);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_oejts_items WHERE btrim(left_th)='' OR btrim(right_th)=''"))[0].c,0);
 const s=(await q('SELECT tbs_oejts_score($1::jsonb) s',[JSON.stringify(all(32,3))]))[0].s;
 assert.deepEqual(s.scores,{IE:24,SN:24,FT:24,JP:24});
});

test('OEJTS letters follow the answers',async()=>{
 const g=await signs();
 const lean=(want)=>all(32,n=>{const {scale,sign}=g[n];const hi=want[scale];return (hi?sign:-sign)>0?5:1;});
 const t=async(a)=>(await q('SELECT tbs_oejts_score($1::jsonb) s',[JSON.stringify(a)]))[0].s.type;
 assert.equal(await t(lean({IE:1,SN:1,FT:1,JP:1})),'ENTP');
 assert.equal(await t(lean({IE:0,SN:0,FT:0,JP:0})),'ISFJ');
 const a=all(32,3);a['15']=5;a['23']=5;a['22']=5;a['6']=5;a['9']=5;a['13']=1;
 assert.equal(await t(a),'ESTJ');
});

test('each test can be done once, even after deleting results',async()=>{
 let s=await emp('assess-state',{accountId:P});
 assert.equal(s.access,true);assert.equal(s.oejtsItems,null);
 await emp('assess-consent',{accountId:P});
 s=await emp('assess-state',{accountId:P});
 assert.equal(s.oejtsItems.length,32);assert.equal(s.oejtsItems[0].leftTh,'จดเป็นรายการ');assert.equal(s.oejts,null);assert.equal(s.locked,false);
 assert.equal((await emp('assess-oejts',{accountId:P,answers:all(31,3)})).statusCode,422);
 assert.equal((await emp('assess-oejts',{accountId:P,answers:{...all(31,3),32:7}})).statusCode,422);
 s=await emp('assess-oejts',{accountId:P,answers:all(32,3)});
 assert.equal(s.ok,true);assert.equal(s.oejts.type,'ISFJ');assert.equal(s.oejtsItems,null);
 assert.equal((await emp('assess-oejts',{accountId:P,answers:all(32,5)})).statusCode,409);
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:await bf(4)})).ok,true);
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:await bf(2)})).statusCode,409);

 await emp('assess-withdraw',{accountId:P});
 assert.equal((await q('SELECT count(*)::int c FROM tbs_oejts_results WHERE user_id=$1',[P]))[0].c,0);
 assert.equal((await q('SELECT count(*)::int c FROM tbs_bigfive_results WHERE user_id=$1',[P]))[0].c,0);
 await emp('assess-consent',{accountId:P});
 s=await emp('assess-state',{accountId:P});
 assert.equal(s.locked,true);assert.equal(s.oejtsLocked,true);assert.equal(s.items,null);assert.equal(s.oejtsItems,null);
 const again=await emp('assess-oejts',{accountId:P,answers:all(32,5)});
 assert.equal(again.statusCode,409);assert.match(again.error,/Ask HR/);
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:await bf(2)})).statusCode,409);
});

test('HR sees both and can reopen each test on its own',async()=>{
 let o=await crm('assess-overview');
 let p=o.people.find(x=>x.id===P);
 assert.equal(p.bigfiveLocked,true);assert.equal(p.oejtsLocked,true);assert.equal(p.oejts,null);

 o=await crm('assess-reset',{userId:P,part:'oejts'});
 p=o.people.find(x=>x.id===P);
 assert.equal(p.oejtsLocked,false);assert.equal(p.bigfiveLocked,true);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_dashboard_account_audit WHERE action='crm-assess-reset-oejts'"))[0].c,1);
 let s=await emp('assess-state',{accountId:P});
 assert.equal(s.oejtsLocked,false);assert.equal(s.oejtsItems.length,32);assert.equal(s.locked,true);
 s=await emp('assess-oejts',{accountId:P,answers:all(32,3)});
 assert.equal(s.oejts.type,'ISFJ');

 o=await crm('assess-reset',{userId:P});
 p=o.people.find(x=>x.id===P);
 assert.equal(p.bigfiveLocked,false);assert.equal(p.oejts,'ISFJ');
 s=await emp('assess-state',{accountId:P});
 assert.equal(s.locked,false);assert.equal(s.items.length,60);
 assert.equal((await emp('assess-bigfive',{accountId:P,answers:await bf(4)})).ok,true);

 assert.equal((await crm('assess-reset',{userId:'U'+'0'.repeat(32),part:'oejts'})).statusCode,404);
 const bad=(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation:'assess-reset',crmUser:'X',crmRole:'sales',body:{userId:P,part:'oejts'}})]))[0].r;
 assert.equal(bad.statusCode,403);
 assert.equal((await q('SELECT count(*)::int c FROM tbs_oejts_results WHERE user_id=$1',[P]))[0].c,1);

 o=await crm('assess-delete',{userId:P});
 p=o.people.find(x=>x.id===P);
 assert.equal(p.oejts,null);assert.equal(p.bigfive,null);
});

test('other HR operations still pass through',async()=>{
 const r=await crm('voice-delete',{id:'nope'});
 assert.notEqual(r.statusCode,403);
});
