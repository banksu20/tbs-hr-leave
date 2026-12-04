import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^0(4[3-9]|[5-9]\d)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
await db.exec(readFileSync('n8n/sql/106_editable_surveys.sql','utf8'));
for(let i=0;i<2;i++)await db.exec(readFileSync('n8n/sql/113_admin_sees_survey_answers.sql','utf8'));
const dash=async(operation,body={},token='a')=>(await q('SELECT tbs_dashboard_auth($1::jsonb) r',[JSON.stringify({operation,sessionHash:token.repeat(64),body})]))[0].r;
const emp=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify(payload)]))[0].r;
const P='U'+'4'.repeat(32),L='U'+'5'.repeat(32),X='U'+'6'.repeat(32),Y='U'+'3'.repeat(32),Z='U'+'2'.repeat(32);
await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES('hr','test','hr'),('it','test','admin'),('acc','test','accounting')");
for(const [u,t] of [['hr','a'],['it','b'],['acc','c']])await q("INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version) SELECT $1,id,version FROM tbs_dashboard_accounts WHERE username=$2",[t.repeat(64),u]);
await q(`INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES
 ($1,91,'Ploy','Dee','Ploy','SEO','active','employee'),($2,92,'Lek','Lead','Lek','SEO','active','employee'),($3,93,'Other','One','Oh','Sales','active','employee'),
 ($4,94,'Yai','Two','Yai','SEO','active','employee'),($5,95,'Zee','Three','Zee','SEO','active','employee')`,[P,L,X,Y,Z]);
await q('UPDATE tbs_employees SET manager_user_id=$2 WHERE user_id = ANY($1)',[[P,Y,Z],L]);
const five=[5,5,5],two=[2,2,2];

test('feedback stays closed until HR adds a tester or turns it on',async()=>{
 assert.deepEqual(await emp('voice-state',{accountId:P}),{ok:true,access:false});
 assert.equal((await emp('voice-send',{accountId:P,body:'Hello there'})).statusCode,403);
 assert.equal((await dash('voice-overview',{},'z')).statusCode,401);
 assert.equal((await dash('voice-overview',{},'c')).statusCode,403);
 let o=await dash('voice-tester-save',{userId:P,tester:true});
 assert.equal(o.people.find(p=>p.id===P).tester,true);
 assert.equal((await emp('voice-state',{accountId:P})).access,true);
 assert.equal((await emp('voice-state',{accountId:X})).access,false);
 o=await dash('voice-settings-save',{enabled:true});
 assert.equal(o.settings.enabled,true);
 assert.equal((await emp('voice-state',{accountId:X})).access,true);
 await dash('voice-settings-save',{enabled:false});
 for(const id of [L,Y,Z])await dash('voice-tester-save',{userId:id,tester:true});
});

test('staff send feedback and HR groups, ranks and replies',async()=>{
 assert.equal((await emp('voice-send',{accountId:P,body:'  '})).statusCode,422);
 let st=await emp('voice-send',{accountId:P,body:'The office aircon is too cold'});
 assert.equal(st.feedback.length,1);assert.equal(st.feedback[0].status,'new');
 await emp('voice-send',{accountId:Y,body:'Aircon in the meeting room is freezing'});
 let o=await dash('voice-overview');
 const ids=o.feedback.map(f=>f.id);
 assert.equal(o.feedback.length,2);assert.ok(o.feedback.every(f=>f.name&&f.body));
 o=await dash('voice-topic',{ids,topic:'Aircon',severity:2});
 assert.ok(o.feedback.every(f=>f.topic==='Aircon'&&f.severity===2&&f.status==='received'));
 assert.equal((await dash('voice-reply',{ids,status:'not_doing'})).statusCode,422);
 assert.equal((await dash('voice-reply',{ids:[999999],status:'done'})).statusCode,404);
 o=await dash('voice-reply',{ids,status:'in_progress',reply:'We asked the building to raise it to 25°C.'});
 assert.ok(o.feedback.every(f=>f.status==='in_progress'&&f.repliedBy==='hr'));
 st=await emp('voice-state',{accountId:P});
 assert.equal(st.feedback[0].reply,'We asked the building to raise it to 25°C.');assert.equal(st.feedback[0].seen,false);
 st=await emp('voice-seen',{accountId:P});
 assert.equal(st.feedback[0].seen,true);
 assert.equal((await emp('voice-state',{accountId:Y})).feedback[0].seen,false);
 for(let i=0;i<9;i++)await emp('voice-send',{accountId:P,body:'Idea number '+i});
 assert.equal((await emp('voice-send',{accountId:P,body:'One too many'})).statusCode,429);
});

test('HR opens a survey round, staff answer and see their own dot',async()=>{
 assert.equal((await emp('voice-state',{accountId:P})).surveys.length,0);
 let o=await dash('voice-round-open',{code:'M1'});
 assert.equal(o.surveys.find(s=>s.code==='M1').round.answered,0);
 assert.equal(o.surveys.find(s=>s.code==='M1').invited,4);
 assert.equal((await dash('voice-round-open',{code:'M1'})).statusCode,409);
 let st=await emp('voice-state',{accountId:P});
 const m1=st.surveys.find(s=>s.code==='M1');
 assert.equal(m1.questions.length,6);assert.equal(m1.mine,null);
 assert.equal((await emp('voice-answer',{accountId:P,roundId:m1.roundId,x:[5,5],y:[1,1,1]})).statusCode,422);
 assert.equal((await emp('voice-answer',{accountId:P,roundId:m1.roundId,x:[5,5,6],y:[1,1,1]})).statusCode,422);
 st=await emp('voice-answer',{accountId:P,roundId:m1.roundId,x:[5,4,3],y:[1,2,2]});
 assert.equal(Number(st.surveys[0].mine.x),4);assert.equal(Number(st.surveys[0].mine.y),1.67);
 o=await dash('voice-overview');
 const r=o.surveys.find(s=>s.code==='M1');
 assert.equal(r.round.answered,1);assert.equal(r.responses[0].name.includes('Ploy'),true);
 const admin=await dash('voice-overview',{},'b');
 assert.equal(admin.scores,true);assert.deepEqual(admin.surveys,o.surveys);
 assert.equal((await dash('voice-overview',{},'c')).surveys,undefined);
 await dash('voice-round-close',{code:'M1'});
 assert.equal((await emp('voice-answer',{accountId:P,roundId:m1.roundId,x:five,y:five})).statusCode,409);
 await dash('voice-round-open',{code:'M1'});
 const next=(await emp('voice-state',{accountId:P})).surveys.find(s=>s.code==='M1');
 await emp('voice-answer',{accountId:P,roundId:next.roundId,x:five,y:five});
 const prev=(await dash('voice-overview')).surveys.find(s=>s.code==='M1').responses[0].prev;
 assert.equal(Number(prev.x),4);
});

test('team lead survey goes to people with a lead and shows the lead an average after 3 answers',async()=>{
 await dash('voice-round-open',{code:'G2'});
 assert.equal((await emp('voice-state',{accountId:L})).surveys.some(s=>s.code==='G2'),false);
 const g=(await emp('voice-state',{accountId:P})).surveys.find(s=>s.code==='G2');
 assert.ok(g.lead.includes('Lek'));
 await emp('voice-answer',{accountId:P,roundId:g.roundId,x:five,y:two});
 await emp('voice-answer',{accountId:Y,roundId:g.roundId,x:five,y:two});
 assert.equal((await emp('voice-state',{accountId:L})).team,null);
 await emp('voice-answer',{accountId:Z,roundId:g.roundId,x:two,y:two});
 const team=(await emp('voice-state',{accountId:L})).team;
 assert.equal(team.count,3);assert.equal(Number(team.x),4);assert.equal(Number(team.y),2);
 const o=await dash('voice-overview');
 assert.ok(o.surveys.find(s=>s.code==='G2').responses.every(x=>x.aboutId===L));
});

test('HR edits a closed survey and the old wording is kept',async()=>{
 const o=await dash('voice-overview');const m3=o.surveys.find(v=>v.code==='M3');
 const questions=m3.questions.map(x=>({...x,en:x.en+' (new)',th:x.th+' ใหม่'}));
 const body={code:'M3',titleEn:'Teamwork',titleTh:'การทำงานเป็นทีม',xEn:m3.xEn,xTh:m3.xTh,yEn:m3.yEn,yTh:m3.yTh,questions};
 assert.equal((await dash('voice-survey-save',body,'c')).statusCode,403);
 assert.equal((await dash('voice-survey-save',{...body,questions:questions.slice(0,5)})).statusCode,422);
 assert.equal((await dash('voice-survey-save',{...body,titleTh:' '})).statusCode,422);
 const saved=await dash('voice-survey-save',body);
 const n=saved.surveys.find(v=>v.code==='M3');
 assert.equal(n.titleEn,'Teamwork');
 assert.ok(n.questions.every(x=>x.en.endsWith('(new)')));
 const [e]=await q("SELECT before->>'titleEn' b,after->>'titleEn' a,edited_by FROM tbs_survey_edits WHERE code='M3'");
 assert.deepEqual(e,{b:m3.titleEn,a:'Teamwork',edited_by:'hr'});
 await dash('voice-survey-save',body);
 assert.equal((await q("SELECT count(*)::int c FROM tbs_survey_edits"))[0].c,1);
 await dash('voice-round-open',{code:'M3'});
 assert.equal((await dash('voice-survey-save',body)).statusCode,409);
 await dash('voice-round-close',{code:'M3'});
 assert.equal((await dash('voice-round-open',{code:'Q9'})).statusCode,404);
});
