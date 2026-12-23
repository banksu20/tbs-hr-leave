import liff from '@line/liff';
export interface OfficeShift {id:number;date:string;in:string;out:string|null;missedOut:boolean;workedMin:number;inPhoto:boolean;outPhoto:boolean}
export interface OfficeState {open:boolean;consented:boolean;onNetwork:boolean;today:string;shiftToday?:[string,string]|null;settings:{workMinutes:number;photoDays:number};current:OfficeShift|null;shifts:OfficeShift[];weekMin:number}
export class OfficeError extends Error {constructor(message:string,public status:number,public state?:OfficeState){super(message);}}
const token=()=>{const t=liff.getAccessToken();if(!t)throw new OfficeError('Please open this page in LINE.',401);return t;};
async function call(body?:Record<string,unknown>):Promise<OfficeState>{
 const r=await fetch('/api/office',{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token()}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const b=await r.json().catch(()=>({error:'Service unavailable'}));
 if(!r.ok||!b.ok)throw new OfficeError(b?.error||'Service unavailable',r.status,b?.shifts?b:undefined);
 return b as OfficeState;
}
export const loadOffice=()=>call();
export const officeAction=(action:'in'|'out'|'consent',body:Record<string,unknown>={})=>call({action,...body});
export const OFFICE_PENDING='tbs-office-pending';
