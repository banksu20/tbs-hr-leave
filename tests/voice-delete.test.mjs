import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','128_group_health','129_approved_email_list','132_voice_delete','132_voice_delete'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={},crmUser='Fon')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser,crmRole:'admin',body})]))[0].r;
const A='U'+'6'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,92,'Dao','Star','Dao','SEO','active','employee')",[A]);
const item=(body)=>q("INSERT INTO tbs_voice_items(user_id,body,topic,status,reply) VALUES($1,$2,'Test','done','ok') RETURNING id",[A,body]).then(r=>r[0].id);

test('delete stays closed until the crm-hr account is on',async()=>{
 const id=await item('closed check');
 assert.equal((await crm('voice-delete',{id})).statusCode,503);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_voice_items WHERE id=$1',[id]))[0].n,1);
 await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
});

test('HR deletes one item from the CRM and a copy is kept',async()=>{
 const keep=await item('keep me');
 const id=await item('TEST please ignore');
 const r=await crm('voice-delete',{id});
 assert.deepEqual(r,{ok:true,deleted:id});
 assert.equal((await q('SELECT count(*)::int n FROM tbs_voice_items WHERE id=$1',[id]))[0].n,0);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_voice_items WHERE id=$1',[keep]))[0].n,1);
 const [saved]=await q('SELECT item_id,user_id,snapshot,removed_by FROM tbs_voice_items_removed WHERE item_id=$1',[id]);
 assert.equal(saved.user_id,A);assert.equal(saved.snapshot.body,'TEST please ignore');assert.equal(saved.snapshot.reply,'ok');assert.equal(saved.removed_by,'CRM · Fon');
 const audit=await q("SELECT target FROM tbs_dashboard_account_audit WHERE action='crm-voice-delete'");
 assert.equal(audit.length,1);assert.match(audit[0].target,new RegExp(`item ${id} · Fon`));
 assert.equal((await crm('voice-delete',{id})).statusCode,404);
});

test('bad requests are refused and other operations pass through',async()=>{
 const id=await item('stays');
 for(const body of [{},{id:'x'},{id:-1},{id:'1;drop'}])assert.equal((await crm('voice-delete',body)).statusCode,422,JSON.stringify(body));
 assert.equal((await crm('voice-delete',{id},' ')).statusCode,422);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_voice_items WHERE id=$1',[id]))[0].n,1);
 assert.equal((await crm('approved-email')).ok,true);
 assert.equal((await crm('no-such-thing')).statusCode,403);
});
