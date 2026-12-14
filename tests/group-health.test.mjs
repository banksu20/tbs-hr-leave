import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
await db.exec(readFileSync('n8n/sql/106_editable_surveys.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/113_admin_sees_survey_answers.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/124_kudos_and_summary.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/125_matrices.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/126_review_fixes.sql','utf8'));
const dash=async(operation,body={},token='a')=>(await q('SELECT tbs_dashboard_auth($1::jsonb) r',[JSON.stringify({operation,sessionHash:token.repeat(64),body})]))[0].r;
for(const f of ['127_assessments','128_group_health','128_group_health'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const P='U'+'4'.repeat(32),L='U'+'5'.repeat(32),Y='U'+'3'.repeat(32),Z='U'+'2'.repeat(32);
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
await q(`INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES
 ($1,91,'Ploy','Dee','Ploy','SEO','active','employee'),($2,92,'Lek','Lead','Lek','SEO','active','employee'),
 ($3,94,'Yai','Two','Yai','SEO','active','employee'),($4,95,'Zee','Three','Zee','SEO','active','employee')`,[P,L,Y,Z]);
const crm=async(operation,body={},crmRole='hr')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser:'HR',crmRole,body})]))[0].r;
const month=new Date().toISOString().slice(0,7);
const rows=[{name:'Ploy TBS',groups:4,health:80,within60:90,replies:20,waiting:0,otherReplies:12},{name:'Yai TBS',groups:2,health:40,within60:50,replies:8,waiting:1,otherReplies:0},{name:'Ghost',groups:1,health:60,within60:null,replies:0,waiting:0,otherReplies:0}];

test('any CRM role can read the weights, only hr can do the rest',async()=>{
 const w=await crm('health-weights',{},'admin');
 assert.deepEqual(w.weights,{reply:30,pending:20,contact:20,mood:20,report:10});
 assert.equal((await crm('health-overview',{},'admin')).statusCode,403);
 assert.equal((await crm('health-overview')).ok,true);
});

test('weights must add up to 100',async()=>{
 assert.equal((await crm('health-settings-save',{weights:{reply:30,pending:20,contact:20,mood:20,report:20},reportDays:30})).statusCode,422);
 assert.equal((await crm('health-settings-save',{weights:{reply:40,pending:20,contact:20,mood:10,report:10},reportDays:6})).statusCode,422);
 const o=await crm('health-settings-save',{weights:{reply:40,pending:20,contact:20,mood:10,report:10},reportDays:30});
 assert.equal(o.settings.weights.reply,40);
});

test('a month is saved by LINE name and linked names get the employee',async()=>{
 await crm('health-link-save',{name:'Ploy TBS',userId:P});
 let o=await crm('health-month-save',{month,asOf:new Date().toISOString().slice(0,10),rows});
 const m=o.months[0];
 assert.equal(m.rows.length,3);
 assert.equal(m.rows.find(r=>r.name==='Ploy TBS').userId,P);
 assert.equal(m.rows.find(r=>r.name==='Ghost').userId,null);
 o=await crm('health-link-save',{name:'Yai TBS',userId:Y});
 assert.equal(o.months[0].rows.find(r=>r.name==='Yai TBS').userId,Y);
 o=await crm('health-month-save',{month,asOf:new Date().toISOString().slice(0,10),rows:rows.slice(0,2)});
 assert.equal(o.months[0].rows.length,2);
 assert.equal((await crm('health-month-save',{month:'2099-01',asOf:'2099-01-01',rows})).statusCode,422);
 assert.equal((await crm('health-month-save',{month,asOf:'2026-01-01',rows:[{name:'x',groups:'many'}]})).statusCode,422);
 assert.equal(o.months[0].rows.length,2);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_dashboard_account_audit WHERE action='crm-health-month-save'"))[0].c,2);
});

test('M3 uses group health for results and other-group replies for helping',async()=>{
 const rid=(await q("INSERT INTO tbs_survey_rounds(code) VALUES('M3') RETURNING id"))[0].id;
 for(const u of [P,Y])await q("INSERT INTO tbs_survey_responses(round_id,user_id,answers,x,y) VALUES($1,$2,'{}',3,3)",[rid,u]);
 const d=(await q("SELECT tbs_matrix_admin('matrix-overview','{}'::jsonb,'CRM · HR') r"))[0].r.defs.find(x=>x.code==='M3');
 const ploy=d.cycles[0].people.find(p=>p.userId===P),yai=d.cycles[0].people.find(p=>p.userId===Y);
 assert.equal(Number(ploy.data.v),4.2);assert.equal(Number(yai.data.v),2.6);
 assert.equal(ploy.data.replies,12);assert.equal(Number(ploy.data.health),80);
 assert.ok(Number(ploy.data.h)>Number(yai.data.h));
 assert.equal(Number(ploy.v),Number(((3+4.2)/2).toFixed(2)));
 await q('UPDATE tbs_survey_rounds SET closed_at=now() WHERE id=$1',[rid]);
 assert.equal(Number((await q('SELECT dv FROM tbs_matrix_results WHERE round_id=$1 AND user_id=$2',[rid,P]))[0].dv),4.2);
});

test('unlinking clears the employee from saved months',async()=>{
 const o=await crm('health-link-save',{name:'Yai TBS',userId:''});
 assert.equal(o.months[0].rows.find(r=>r.name==='Yai TBS').userId,null);
});
