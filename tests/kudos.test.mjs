import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
await db.exec(readFileSync('n8n/sql/106_editable_surveys.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/113_admin_sees_survey_answers.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/124_kudos_and_summary.sql','utf8'));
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

test('staff can thank a colleague once a day, never themselves',async()=>{
 const r=await emp('voice-thank',{accountId:P,toUserId:L,note:'Helped me fix the report'});
 assert.equal(r.ok,true);
 assert.equal(r.thanks.sent[0].note,'Helped me fix the report');
 assert.ok(r.colleagues.every(c=>c.id!==P));
 assert.equal((await emp('voice-thank',{accountId:P,toUserId:L,note:'Again thanks'})).statusCode,429);
 assert.equal((await emp('voice-thank',{accountId:P,toUserId:P,note:'Myself'})).statusCode,422);
 assert.equal((await emp('voice-thank',{accountId:P,toUserId:X,note:'no'})).statusCode,422);
 const lek=await emp('voice-state',{accountId:L});
 assert.equal(lek.thanks.received.length,1);
 assert.equal(lek.thanks.monthReceived,1);
 assert.match(lek.thanks.received[0].from,/Ploy/);
});

test('HR sees thank-yous and can hide one, accounting cannot',async()=>{
 const o=await dash('voice-overview');
 assert.equal(o.thanks.length,1);
 const id=o.thanks[0].id;
 assert.equal((await dash('voice-thank-hide',{id,hidden:true},'c')).statusCode,403);
 const h=await dash('voice-thank-hide',{id,hidden:true});
 assert.equal(h.thanks[0].hidden,true);
 assert.equal((await emp('voice-state',{accountId:L})).thanks.received.length,0);
 await dash('voice-thank-hide',{id,hidden:false});
 assert.equal((await emp('voice-state',{accountId:L})).thanks.received.length,1);
});

test('monthly summary is a draft until published, and notifies only once',async()=>{
 const month=(await q("SELECT to_char(now() AT TIME ZONE 'Asia/Bangkok','YYYY-MM') m"))[0].m;
 const jobs=async()=>Number((await q("SELECT count(*) n FROM tbs_sync_jobs WHERE payload::text LIKE '%HR monthly update%'"))[0].n);
 const d=await dash('voice-summary-save',{month,body:'Draft text',publish:false,notify:true});
 assert.equal(d.summaries[0].publishedAt,null);
 assert.equal((await emp('voice-state',{accountId:P})).summary,null);
 assert.equal(await jobs(),0);
 const p=await dash('voice-summary-save',{month,body:'We fixed the aircon.',publish:true,notify:true});
 assert.equal(p.notified,5);
 assert.equal(await jobs(),5);
 assert.equal((await emp('voice-state',{accountId:P})).summary.body,'We fixed the aircon.');
 const again=await dash('voice-summary-save',{month,body:'We fixed the aircon and the printer.',publish:true,notify:true});
 assert.equal(again.notified,0);
 assert.equal(await jobs(),5);
 assert.equal((await q("SELECT bool_and(tbs_line_job_wanted(payload)) ok FROM tbs_sync_jobs WHERE payload::text LIKE '%HR monthly update%'"))[0].ok,true);
 assert.equal((await dash('voice-summary-save',{month:'2020-01',body:'old',publish:false})).statusCode,422);
});
