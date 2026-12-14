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
const emp=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify(payload)]))[0].r;
const P='U'+'4'.repeat(32),L='U'+'5'.repeat(32),X='U'+'6'.repeat(32),Y='U'+'3'.repeat(32),Z='U'+'2'.repeat(32);
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('hr','test','hr'),('it','test','admin'),('acc','test','accounting')");
for(const [u,t] of [['hr','a'],['it','b'],['acc','c']])await q("INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version) SELECT $1,id,version FROM tbs_dashboard_accounts WHERE username=$2",[t.repeat(64),u]);
await q(`INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES
 ($1,91,'Ploy','Dee','Ploy','SEO','active','employee'),($2,92,'Lek','Lead','Lek','SEO','active','employee'),($3,93,'Other','One','Oh','Sales','active','employee'),
 ($4,94,'Yai','Two','Yai','SEO','active','employee'),($5,95,'Zee','Three','Zee','SEO','active','employee')`,[P,L,X,Y,Z]);
await q('UPDATE tbs_employees SET manager_user_id=$2 WHERE user_id = ANY($1)',[[P,Y,Z],L]);

await q('UPDATE tbs_voice_settings SET enabled=true');
const adm=async(op,b={})=>(await q('SELECT tbs_matrix_admin($1,$2::jsonb,$3) r',[op,JSON.stringify(b),'CRM · HR']))[0].r;
const def=async(code)=>(await adm('matrix-overview')).defs.find(d=>d.code===code);
const open=async(code)=>(await q('INSERT INTO tbs_survey_rounds(code) VALUES($1) RETURNING id',[code]))[0].id;
const close=async(rid)=>q('UPDATE tbs_survey_rounds SET closed_at=now() WHERE id=$1',[rid]);
const answer=async(rid,uid,x,y,about=null)=>q("INSERT INTO tbs_survey_responses(round_id,user_id,about_user_id,answers,x,y) VALUES($1,$2,$3,'{}',$4,$5)",[rid,uid,about,x,y]);

test('all 11 matrices are seeded and only the 4 pilots are on',async()=>{
 const o=await adm('matrix-overview');
 assert.equal(o.defs.length,11);
 assert.deepEqual(o.defs.filter(d=>d.active).map(d=>d.code),['O1','G2','M1','M3']);
 assert.equal((await adm('matrix-def-save',{...(await def('S1')),boxes:(await def('S1')).boxes,active:true})).statusCode,409);
});

test('survey axes are mapped to the matrix axes',async()=>{
 const rid=await open('O1');
 await answer(rid,P,4,2);
 const c=(await def('O1')).cycles[0];
 assert.deepEqual([c.people[0].h,c.people[0].v],[2,4]);
 assert.equal(c.org.n,1);
});

test('a lead dot comes from the team and staff see it only with 3 answers',async()=>{
 const rid=await open('G2');
 await answer(rid,P,4,3,L);await answer(rid,Y,4,3,L);
 assert.equal((await def('G2')).cycles[0].people[0].others.n,2);
 assert.equal((await emp('voice-state',{accountId:L})).matrices.length,0);
 await answer(rid,Z,4,3,L);
 assert.equal((await emp('voice-state',{accountId:L})).matrices.length,0);
 assert.equal((await emp('voice-state',{accountId:L})).team,null);
 await close(rid);
 const st=await emp('voice-state',{accountId:L});
 assert.equal(st.team.count,3);
 const mine=st.matrices[0];
 assert.equal(mine.code,'G2');
 assert.deepEqual([mine.path[0].h,mine.path[0].v],[3,4]);
});

test('M3 mixes self answers with thank-yous, and HR can adjust by 1 with a reason',async()=>{
 const rid=await open('M3');
 for(const u of [P,L,X,Y,Z])await answer(rid,u,3,3);
 await q("INSERT INTO tbs_kudos(from_user_id,to_user_id,note,created_at) VALUES($1,$2,'thanks!',now()-interval '40 days'),($3,$2,'thanks!',now())",[L,P,X]);
 let me=(await def('M3')).cycles[0].people.find(p=>p.userId===P);
 assert.equal(me.data.thanks,2);
 assert.ok(me.data.h>3);
 assert.ok(me.h>3);
 assert.equal((await adm('matrix-adjust',{roundId:rid,userId:P,axis:'v',delta:1,reason:'no'})).statusCode,422);
 assert.equal((await adm('matrix-adjust',{roundId:rid,userId:P,axis:'v',delta:2,reason:'Closed a big deal'})).statusCode,422);
 await adm('matrix-adjust',{roundId:rid,userId:P,axis:'v',delta:1,reason:'Closed a big deal'});
 me=(await def('M3')).cycles[0].people.find(p=>p.userId===P);
 assert.equal(me.v,4);
 assert.equal(me.adjust.reasonV,'Closed a big deal');
 await adm('matrix-adjust',{roundId:rid,userId:P,axis:'v',delta:0});
 assert.equal((await def('M3')).cycles[0].people.find(p=>p.userId===P).v,3);
});

test('targets show to the person as the hollow dot',async()=>{
 assert.equal((await adm('matrix-goal-save',{code:'M3',userId:P,goal:{h:6,v:4}})).statusCode,422);
 const o=await adm('matrix-goal-save',{code:'M3',userId:P,goal:{h:4.5,v:4},note:'Help one other group'});
 assert.equal(o.goals[0].setBy,'CRM · HR');
 const m3=(await emp('voice-state',{accountId:P})).matrices.find(m=>m.code==='M3');
 assert.deepEqual(m3.goal,{h:4.5,v:4,note:'Help one other group'});
 await adm('matrix-goal-save',{code:'M3',userId:P,goal:null});
 assert.equal((await adm('matrix-overview')).goals.length,0);
});

test('closing a round freezes results, and every adjustment is logged',async()=>{
 const rid=(await q("SELECT id FROM tbs_survey_rounds WHERE code='M3'"))[0].id;
 await adm('matrix-adjust',{roundId:rid,userId:P,axis:'h',delta:-1,reason:'Missed handovers'});
 await close(rid);
 const before=(await def('M3')).cycles[0].people.find(p=>p.userId===P);
 await q("UPDATE tbs_kudos SET hidden_at=now() WHERE to_user_id=$1",[P]);
 await q("DELETE FROM tbs_employees WHERE user_id=$1",[X]);
 const after=(await def('M3')).cycles[0];
 assert.equal(after.people.find(p=>p.userId===P).data.thanks,before.data.thanks);
 assert.equal(after.people.find(p=>p.userId===P).h,before.h);
 assert.equal(after.people.length,4);
 await adm('matrix-adjust',{roundId:rid,userId:P,axis:'h',delta:0});
 const log=await q('SELECT delta,reason FROM tbs_matrix_adjust_log WHERE user_id=$1 AND axis=$2 ORDER BY id',[P,'h']);
 assert.deepEqual(log.map(l=>l.delta),[-1,0]);
 assert.equal(log[0].reason,'Missed handovers');
 const mine=(await emp('voice-state',{accountId:P})).matrices.find(m=>m.code==='M3');
 assert.equal(mine.path.length,1);
});

test('the CRM bridge only lets the hr role reach matrices',async()=>{
 await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT DO NOTHING");
 const crm=async(payload)=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify(payload)]))[0].r;
 assert.equal((await crm({operation:'matrix-overview',crmUser:'IT',crmRole:'admin',body:{}})).statusCode,403);
 assert.equal((await crm({operation:'matrix-overview',crmUser:'IT',body:{}})).statusCode,403);
 assert.equal((await crm({operation:'matrix-overview',crmUser:'HR',crmRole:'hr',body:{}})).ok,true);
 assert.equal((await crm({operation:'voice-summary-save',crmUser:'HR',body:{month:'bad'}})).ok,false);
});
