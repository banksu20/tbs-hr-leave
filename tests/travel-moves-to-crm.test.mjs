import {createHash} from 'node:crypto';import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|12[01])_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const crm=async(operation,body={})=>(await q('SELECT tbs_crm_accounting($1::jsonb) r',[JSON.stringify({operation,body,crmUser:'Fon'})]))[0].r;
const session=async(username,role)=>{
 const id=(await q("INSERT INTO tbs_dashboard_accounts(username,password_hash,role) VALUES($1,'x',$2) RETURNING id",[username,role]))[0].id;
 const h=createHash('sha256').update(username).digest('hex');
 await q("INSERT INTO tbs_dashboard_sessions(token_hash,account_id,version,expires_at) VALUES($1,$2,1,now()+interval '1 hour')",[h,id]);
 return h;
};
const dash=async(h,operation,body={})=>(await q('SELECT tbs_dashboard_auth($1::jsonb) r',[JSON.stringify({operation,sessionHash:h,body})]))[0].r;

test('after the move the CRM link is on and the HR dashboard can no longer work travel claims',async()=>{
 assert.equal((await q("SELECT active FROM tbs_dashboard_accounts WHERE username='crm'"))[0].active,true);
 assert.equal((await crm('travel-trips')).ok,true);
 assert.equal((await crm('travel-settings')).ok,true);
 for(const [user,role] of [['boss','admin'],['people','hr'],['money','accounting']]){
  const h=await session(user,role);
  for(const op of ['travel-trips','travel-decide','travel-mark','travel-payout-paid','travel-settings-save','travel-trip-form-email'])assert.equal((await dash(h,op)).statusCode,410,`${role} ${op}`);
  assert.notEqual((await dash(h,'company-calendar')).statusCode,410);
 }
 assert.equal((await dash('nobody','travel-trips')).statusCode,401);
});

test('the accountant LINE card and month-end reminder open the CRM',async()=>{
 const card=(await q("SELECT pg_get_functiondef('tbs_trip_accountant_card(tbs_trips)'::regprocedure) d"))[0].d;
 assert.match(card,/https:\/\/crm\.womenrefugeeroute\.org\/accounting\/travel\?trip=/);assert.doesNotMatch(card,/view=travel/);
 const rem=(await q("SELECT pg_get_functiondef('tbs_travel_payout_reminder(timestamptz)'::regprocedure) d"))[0].d;
 assert.match(rem,/https:\/\/crm\.womenrefugeeroute\.org\/accounting\/travel\?tab=payout&month=/);assert.doesNotMatch(rem,/view=travel/);
});

test('running the move again changes nothing',async()=>{
 await db.exec(readFileSync('n8n/sql/120_travel_moves_to_crm.sql','utf8'));
 assert.equal((await crm('travel-trips')).ok,true);
 const h=await session('again','admin');
 assert.equal((await dash(h,'travel-trips')).statusCode,410);
});
