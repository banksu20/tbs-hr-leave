import liff from '@line/liff';
export interface Shift {id:number;date:string;in:string;out:string|null;missedOut:boolean;edited:boolean;workedMin:number;overtimeMin:number;inPhoto?:boolean;outPhoto?:boolean;inLat?:number|null;inLng?:number|null;inAccuracy?:number|null;outLat?:number|null;outLng?:number|null;outAccuracy?:number|null}
export type FixStatus='pending'|'approved'|'rejected'|'cancelled';
export interface Fix {id:number;userId:string;employee:string;shiftId:number|null;date:string;in:string;out:string;workedMin:number;reason:string;status:FixStatus;decidedBy:string|null;decidedAt:string|null;note:string|null;createdAt:string;was:{in:string;out:string|null;missedOut:boolean}|null}
export interface AttendanceSettings {workMinutes:number;breakMinutes:number;breakAfterMinutes:number;locationDays:number}
export type AttendanceKind='part-time'|'wfh';
export interface AttendanceState {enabled:boolean;member:boolean;eligible:boolean;consented?:boolean;kind:AttendanceKind;wfhDays:number[];workToday:boolean;settings:AttendanceSettings;today:string;open:Shift|null;shifts:Shift[];weekMin:number;monthMin:number;fixes:Fix[]}
export class AttendanceError extends Error {constructor(message:string,public status:number,public state?:AttendanceState){super(message);}}

const token=()=>{const t=liff.getAccessToken();if(!t)throw new AttendanceError('Please open this page in LINE.',401);return t;};
async function call(body?:Record<string,unknown>):Promise<AttendanceState>{
 const r=await fetch('/api/attendance',{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token()}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const b=await r.json().catch(()=>({error:'Service unavailable'}));
 if(!r.ok||!b.ok)throw new AttendanceError(b?.error||'Service unavailable',r.status,b?.shifts?b:undefined);
 return b as AttendanceState;
}
export const loadAttendance=()=>call();
export const attendanceAction=(action:string,body:Record<string,unknown>={})=>call({action,...body});
export type FailStage='photo'|'location'|'saving'|'reload';
export const reportFailure=(punch:'in'|'out',stage:FailStage,reason?:string)=>{void call({action:'failed',for:punch,stage,reason:(reason??'').slice(0,300)}).catch(()=>undefined);};
const PENDING='tbs-attendance-pending';
export const markPending=(punch:'in'|'out',key=PENDING)=>{try{localStorage.setItem(key,JSON.stringify({punch,at:Date.now()}));}catch{return;}};
export const clearPending=(key=PENDING)=>{try{localStorage.removeItem(key);}catch{return;}};
export function takePending(maxAgeMs=15*60000,key=PENDING):'in'|'out'|null{
 let v:{punch?:unknown;at?:unknown}|null=null;
 try{v=JSON.parse(localStorage.getItem(key)??'null');}catch{v=null;}
 clearPending(key);
 if(!v||(v.punch!=='in'&&v.punch!=='out')||typeof v.at!=='number'||Date.now()-v.at>maxAgeMs)return null;
 return v.punch;
}

export const hours=(min:number)=>{const m=Math.max(0,Math.round(min));return `${Math.floor(m/60)}:${String(m%60).padStart(2,'0')}`;};
export const clock=(iso:string|null|undefined)=>iso?new Date(iso).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}):'—';
export const bkkTime=(iso:string)=>clock(iso);
export const dayLabel=(date:string,th:boolean)=>new Date(date+'T00:00:00+07:00').toLocaleDateString(th?'th-TH':'en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Bangkok'});
export const mapLink=(lat:number|null|undefined,lng:number|null|undefined)=>lat!=null&&lng!=null?`https://www.google.com/maps?q=${lat},${lng}`:null;
export const weekdays=(days:number[],th:boolean)=>days.map(d=>new Date(Date.UTC(2024,0,d)).toLocaleDateString(th?'th-TH':'en-GB',{weekday:'short',timeZone:'UTC'})).join(', ');
export async function prepareSelfie(file:File):Promise<string>{
 if(!file.type.startsWith('image/'))throw new AttendanceError('Please take a photo.',422);
 const bitmap=await createImageBitmap(file).catch(()=>{throw new AttendanceError('This photo could not be opened. Try again.',422);});
 try{
  for(const side of [1600,1200,800]){
   const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
   const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
   const ctx=canvas.getContext('2d');if(!ctx)continue;
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const q of [0.85,0.7]){
    const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,'image/jpeg',q));
    if(!blob)continue;
    const b64=await new Promise<string>((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]??'');r.onerror=()=>no(r.error);r.readAsDataURL(blob);});
    if(b64.startsWith('/9j/')&&b64.length<=2500000)return b64;
   }
  }
 }finally{bitmap.close?.();}
 throw new AttendanceError('This photo could not be used. Try again.',422);
}
