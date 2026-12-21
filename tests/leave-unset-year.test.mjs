import test from 'node:test';
import assert from 'node:assert/strict';
import loadTS from './load-ts.cjs';
const {unsetLeaveYear,exceedsBalance}=loadTS({})('src/lib/leavePolicy.ts');
const {leaveErrorMessage}=loadTS({})('src/lib/leaveErrorMessage.ts');
const b=(year,known,allowed)=>({year,known,allowed});
const p=(balances,extra={})=>({unlimited:false,balances,...extra});
test('a year without an allowance is named instead of reported as over quota',()=>{
 assert.equal(unsetLeaveYear(p([b(2026,true,true),b(2027,false,false)]),'vacation'),2027);
 assert.equal(unsetLeaveYear(p([b(2027,false,false)]),'personal'),2027);
});
test('a real over-quota request, sick leave, unlimited staff and interns keep their own messages',()=>{
 const over=p([b(2026,true,false)]);
 assert.equal(exceedsBalance(over,'vacation'),true);
 assert.equal(unsetLeaveYear(over,'vacation'),null);
 assert.equal(unsetLeaveYear(p([b(2026,true,true)]),'vacation'),null);
 assert.equal(unsetLeaveYear(p([b(2027,false,false)]),'sick'),null);
 assert.equal(unsetLeaveYear(p([b(2027,false,false)],{unlimited:true}),'vacation'),null);
 assert.equal(unsetLeaveYear(p([b(2027,false,false)],{isIntern:true}),'vacation'),null);
 assert.equal(unsetLeaveYear(null,'vacation'),null);
});
test('the server message is clear in both languages',()=>{
 const m='Leave allowance is not configured for 2027. Contact HR.';
 assert.match(leaveErrorMessage(m,'en'),/isn’t set up yet/);
 assert.match(leaveErrorMessage(m,'th'),/ยังไม่เปิดสิทธิ์ลา/);
});
