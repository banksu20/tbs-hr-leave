import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|130|131|137|138|139|140|141|142|143|145|146)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const S='U'+'7'.repeat(32),office={lat:13.737014,lng:100.610969};
const go=async(operation,payload)=>(await q('SELECT tbs_cancellation($1,$2::jsonb) r',[operation,JSON.stringify({accountId:S,...payload})]))[0].r;
await q("INSERT INTO tbs_employees(user_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,'Nam','Test','Nam','SEM','active','employee')",[S]);
await q("INSERT INTO tbs_travel_access(user_id,allowed) VALUES($1,true)",[S]);
await q("UPDATE tbs_travel_settings SET office_lat=$1,office_lng=$2,car_rate=7",[office.lat,office.lng]);
assert.equal((await go('travel-payee-save',{nameTh:'นาม ทดสอบ',nameEn:'Nam Test',position:'Sales',idNo:'1-1020-02406-94-1',bank:'กสิกรไทย',account:'041-1-64428-6'})).ok,true);
const flagged=async()=>{
 const s=await go('travel-start',{purpose:'care',mode:'car',startFrom:'office',clientName:'Client B',destLat:13.75,destLng:100.54,appointment:'14:00'});
 assert.equal(s.ok,true);const t=s.trip;
 assert.equal((await go('travel-arrive',{tripId:t.id,stopId:t.stops[0].id,prevPointId:t.points[0].id,lat:13.78,lng:100.54,accuracy:12,km:15,manualReason:'The map pin was wrong'})).ok,true);
 const sent=(await go('travel-submit',{tripId:t.id})).submitted;assert.equal(sent.status,'flagged');return t.id;
};
const reject=id=>q("UPDATE tbs_trips SET status='rejected',decided_at=now(),decided_by='CRM · Da',decision_note='Wrong client' WHERE id=$1",[id]);
const mine=async id=>(await go('travel-state',{})).recent.find(t=>t.id===id);

test('a rejected claim shows the reason, can be fixed, and goes back to accounting for a check',async()=>{
 const id=await flagged();await reject(id);
 const msg=(await q("SELECT payload#>>'{messages,0,text}' t FROM tbs_sync_jobs WHERE kind='line' AND payload::text LIKE '%Not approved%' ORDER BY created_at DESC LIMIT 1"))[0].t;
 assert.match(msg,/Wrong client/);assert.match(msg,new RegExp('travel\\?fix='+id+'$'));
 let t=await mine(id);assert.equal(t.status,'rejected');assert.equal(t.canFix,true);assert.equal(t.decisionNote,'Wrong client');
 const s=await go('travel-reopen',{tripId:id});
 assert.equal(s.trip.id,id);
 const row=(await q('SELECT status,decided_at,decided_by,reopen_count FROM tbs_trips WHERE id=$1',[id]))[0];
 assert.equal(row.status,'open');assert.equal(row.decided_at,null);assert.equal(row.decided_by,null);assert.equal(row.reopen_count,1);
 const again=(await go('travel-submit',{tripId:id})).submitted;
 assert.equal(again.status,'flagged');assert.ok(again.flags.includes('corrected'));
});

test('a claim rejected after 3 fixes, approved or paid cannot be reopened',async()=>{
 const id=await flagged();await reject(id);
 await q('UPDATE tbs_trips SET reopen_count=3 WHERE id=$1',[id]);
 assert.equal((await mine(id)).canFix,false);
 const r=await go('travel-reopen',{tripId:id});assert.equal(r.ok,false);assert.match(r.error,/3 times/);
 assert.equal((await q('SELECT status,decided_by FROM tbs_trips WHERE id=$1',[id]))[0].decided_by,'CRM · Da');
 for(const status of ['approved','paid']){
  const other=await flagged();await q('UPDATE tbs_trips SET status=$2 WHERE id=$1',[other,status]);
  assert.equal((await mine(other)).canFix,false);
  assert.equal((await go('travel-reopen',{tripId:other})).ok,false);
 }
});

test('other actions still work and the migration can run again',async()=>{
 await db.exec(readFileSync('n8n/sql/146_fix_rejected_claims.sql','utf8'));
 assert.equal((await go('travel-state',{})).ok,true);
 assert.equal((await go('travel-reopen',{tripId:'abc'})).ok,false);
 const id=await flagged();assert.equal((await mine(id)).canFix,true);
});
