import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import loadTS from './load-ts.cjs';
const {errorThai,errorText}=loadTS({})('src/lib/travelErrors.ts');
const read=f=>readFileSync(f,'utf8');
test('every error the staff screen can get has a Thai version',()=>{
 const found=new Set();
 for(const m of read('api/_handlers/travel.ts').matchAll(/error:'([^']+)'/g))found.add(m[1]);
 for(const f of ['api/_lib/maps.ts','api/_lib/crm.ts'])for(const m of read(f).matchAll(/new (?:Maps|Crm)Error\(\d+,'([^']+)'/g))found.add(m[1]);
 for(const m of read('src/lib/travel.ts').matchAll(/'([A-Z][^']+\.)'/g))found.add(m[1]);
 for(const f of ['110_fix_sent_trip','116_form_per_trip'])for(const m of read(`n8n/sql/${f}.sql`).matchAll(/THEN '((?:Accounting has|This trip was)[^']+)'/g))found.add(m[1]);
 for(const f of ['090_travel_reimbursement_form','108_receipt_proofs','137_backdated_trips','138_route_choice','140_route_at_start','141_place_optional_for_fares'])for(const m of read(`n8n/sql/${f}.sql`).matchAll(/'error','([^']+\.)'/g))found.add(m[1]);
 const skip=['Method not allowed','This form was just sent. Wait a minute before sending it again.','The PDF could not be read. Try again.','Add the accounting email in Travel settings first.','Choose a month.','Employee not found.','Check the details and try again.'];
 assert.ok(found.size>40);
 assert.deepEqual([...found].filter(m=>!skip.includes(m)&&!errorThai(m)),[]);
});
test('changing messages, unknown messages and Thai messages are handled',()=>{
 const th=(_,t)=>t,en=e=>e;
 assert.match(errorText('Starting from home is only for appointments before 10:00. Please start from the office.',th),/10:00/);
 assert.match(errorText('Choose a day in the last 30 days, not today.',th),/30/);
 assert.equal(errorText('n8n exploded',th),'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง (n8n exploded)');
 assert.equal(errorText('',th),'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง');
 assert.match(errorText('Failed to fetch',th),/อินเทอร์เน็ต/);
 assert.match(errorText('Load failed',th),/อินเทอร์เน็ต/);
 assert.match(errorText('This link has expired.',th),/หมดอายุ/);
 assert.equal(errorText('หาไม่เจอ',th),'หาไม่เจอ');
 assert.equal(errorText('Trip not found.',en),'Trip not found.');
});
