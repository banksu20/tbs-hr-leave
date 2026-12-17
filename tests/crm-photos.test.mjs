import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','121_crm_hr','123_crm_people_sop','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','132_voice_delete','133_bigfive_english','134_bigfive_once','135_crm_photos','135_crm_photos'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,crmUser='HR')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser,crmRole:'hr',body:{}})]))[0].r;
const A='U'+'1'.repeat(32),B='U'+'2'.repeat(32),C='U'+'3'.repeat(32),R='U'+'4'.repeat(32);
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");
await q(`INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type,picture_url) VALUES
 ($1,81,'A','A','A','SEO','active','employee','https://profile.line-scdn.net/a'),($2,82,'B','B','B','SEO','active','employee',NULL),($3,83,'C','C','C','SEO','active','employee','javascript:alert(1)')`,[A,B,C]);
await q(`INSERT INTO tbs_registrations(user_id,first_name,last_name,nickname,department,employment_type,picture_url) VALUES($1,'R','R','R','SEO','intern','https://profile.line-scdn.net/r')`,[R]);

test('the CRM gets one photo link per person, https only',async()=>{
 const r=await crm('photos');
 assert.equal(r.ok,true);
 assert.equal(r.photos[A],'https://profile.line-scdn.net/a');
 assert.equal(r.photos[R],'https://profile.line-scdn.net/r');
 assert.equal(B in r.photos,false);
 assert.equal(C in r.photos,false);
});

test('needs a CRM user and an open CRM account',async()=>{
 assert.equal((await crm('photos','')).statusCode,422);
 await q("UPDATE tbs_dashboard_accounts SET active=false WHERE username='crm-hr'");
 assert.equal((await crm('photos')).statusCode,503);
 await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm-hr'");
});

test('other operations still pass through',async()=>{
 assert.equal((await crm('assess-overview')).ok,true);
});
