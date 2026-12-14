import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';import {readFileSync,readdirSync} from 'node:fs';
const db=new PGlite();const q=async(s,p=[])=>(await db.query(s,p)).rows;
await db.exec(readFileSync('tests/employee-cancellation.test.mjs','utf8').match(/await db.exec\(`([\s\S]*?)`\);/)[1]);
const files=JSON.parse(readFileSync('tests/leave-policy.test.mjs','utf8').match(/const files=(\[.*?\]);/s)[1].replaceAll("'",'"'));
const later=readdirSync('n8n/sql').filter(f=>/^(0(4[3-9]|[5-9]\d)|1[01]\d|120|122|131)_/.test(f)).sort().map(f=>f.replace('.sql',''));
for(const f of [...files,...later])await db.exec(readFileSync('n8n/sql/'+f+'.sql','utf8'));
const S='U'+'9'.repeat(32);
await q("INSERT INTO tbs_employees(user_id,tbs_id,first_name,last_name,nickname,department,status,employment_type) VALUES($1,83,'Golf','Test','Golf','SEM','active','employee')",[S]);
const trip=async(mode,rate)=>(await q("INSERT INTO tbs_trips(user_id,purpose,mode,start_from,rate,status) VALUES($1,'care',$2,'office',$3,'submitted') RETURNING id",[S,mode,rate]))[0].id;
const point=async(t)=>(await q("INSERT INTO tbs_trip_points(trip_id,kind,lat,lng) VALUES($1,'arrive',13.7,100.5) RETURNING id",[t]))[0].id;
const leg=async(t,km,amount)=>{const a=await point(t),b=await point(t);return (await q("INSERT INTO tbs_trip_legs(trip_id,from_point,to_point,route_km,km,amount) VALUES($1,$2,$3,$4,$4,$5) RETURNING amount",[t,a,b,km,amount]))[0].amount;};

test('the price is always the total km times the rate, to the satang',async()=>{
 const t=await trip('car',6.5);
 assert.equal(Number(await leg(t,1.01,6.57)),6.57);
 assert.equal(Number(await leg(t,1.01,6.57)),6.56);
 assert.equal(Number(await leg(t,33.45,217.43)),217.43);
 const s=(await q("SELECT sum(km) km,sum(amount) amt FROM tbs_trip_legs WHERE trip_id=$1",[t]))[0];
 assert.equal(Number(s.km),35.47);assert.equal(Number(s.amt),230.56);
 const g=await trip('grab',7);
 assert.equal(Number(await leg(g,5,0)),0);
});

test('the reimbursement form shows km with two decimals',async()=>{
 const t=await trip('car',7);
 await leg(t,35.47,248.29);
 const m=(await q("SELECT date_trunc('month',(now() AT TIME ZONE 'Asia/Bangkok'))::date m"))[0].m;
 const f=(await q("SELECT tbs_travel_form_default($1,$2) f",[S,m]))[0].f;
 const line=f.rows.find(r=>/กม\./.test(r.detail)&&Number(r.amount)===248.29);
 assert.ok(line,JSON.stringify(f.rows));
 assert.match(line.detail,/ 35\.47 กม\./);
});
