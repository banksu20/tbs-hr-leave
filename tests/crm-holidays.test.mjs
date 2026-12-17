import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
for(const f of ['106_editable_surveys','113_admin_sees_survey_answers','121_crm_hr','123_crm_people_sop','124_kudos_and_summary','125_matrices','126_review_fixes','127_assessments','132_voice_delete','133_bigfive_english','134_bigfive_once','135_crm_photos','136_crm_holidays','136_crm_holidays'])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={},crmUser='HR')=>(await q('SELECT tbs_crm_hr($1::jsonb) r',[JSON.stringify({operation,crmUser,crmRole:'hr',body})]))[0].r;
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('crm-hr','test','admin') ON CONFLICT(username) DO UPDATE SET active=true");

test('the CRM reads and saves company holidays',async()=>{
 const r=await crm('holidays',{year:2031});
 assert.equal(r.ok,true);
 const s=await crm('holidays-save',{year:2031,revision:r.revision,holidays:[{date:'2031-01-01',name:"New Year's Day",localName:'วันขึ้นปีใหม่'},{date:'2031-04-13',name:'Songkran'}]});
 assert.equal(s.ok,true);
 assert.equal(s.confirmed,true);
 assert.deepEqual(s.holidays.map(h=>h.date),['2031-01-01','2031-04-13']);
 assert.equal(s.holidays[0].localName,'วันขึ้นปีใหม่');
 assert.equal((await q("SELECT count(*)::int n FROM tbs_dashboard_account_audit WHERE action='crm-company-holidays' AND target='HR · 2031'"))[0].n,1);
 assert.equal((await q('SELECT count(*)::int n FROM tbs_dashboard_sessions'))[0].n,0);
 assert.equal((await q("SELECT tbs_working_day('2031-04-14') a,tbs_working_day('2031-04-13') b"))[0].b,false);
});

test('a stale or bad save is refused',async()=>{
 assert.equal((await crm('holidays-save',{year:2031,revision:'old',holidays:[]})).statusCode,409);
 const r=await crm('holidays',{year:2031});
 assert.equal((await crm('holidays-save',{year:2031,revision:r.revision,holidays:[{date:'2032-01-01',name:'X'}]})).statusCode,422);
 assert.equal((await crm('holidays',{year:2031})).holidays.length,2);
});

test('needs a CRM user and an open CRM account',async()=>{
 assert.equal((await crm('holidays',{year:2031},'')).statusCode,422);
 await q("UPDATE tbs_dashboard_accounts SET active=false WHERE username='crm-hr'");
 assert.equal((await crm('holidays',{year:2031})).statusCode,503);
 await q("UPDATE tbs_dashboard_accounts SET active=true WHERE username='crm-hr'");
 assert.equal((await crm('photos')).ok,true);
});
