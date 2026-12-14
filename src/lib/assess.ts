import liff from '@line/liff';
export type Domain='S'|'E'|'C'|'O'|'A';
export interface Strength {key:string;en:string;th:string}
export interface AssessState {
 ok:boolean;access:boolean;
 consent?:{givenAt:string}|null;
 bigfive?:{scores:Record<Domain,number>;takenAt:string}|null;
 via?:{top5:string[];savedAt:string}|null;
 strengths?:Strength[];
 items?:{n:number;th:string}[]|null;
}
const clean=(s:AssessState):AssessState=>s.bigfive?{...s,bigfive:{...s.bigfive,scores:Object.fromEntries(Object.entries(s.bigfive.scores).map(([k,v])=>[k,Number(v)])) as Record<Domain,number>}}:s;
async function call(body?:Record<string,unknown>):Promise<AssessState>{
 const t=liff.getAccessToken();if(!t)throw new Error('Please open this page in LINE.');
 const r=await fetch('/api/assess',{method:body?'POST':'GET',headers:{Authorization:`Bearer ${t}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const b=await r.json().catch(()=>({error:'Service unavailable'}));
 if(!r.ok||!b.ok)throw new Error(b?.error||'Service unavailable');
 return clean(b as AssessState);
}
export const loadAssess=()=>call();
export const giveConsent=()=>call({action:'consent'});
export const withdrawConsent=()=>call({action:'withdraw'});
export const sendBigFive=(answers:Record<string,number>)=>call({action:'bigfive',answers});
export const saveVia=(top5:string[])=>call({action:'via',top5});
export const DOMAINS:{key:Domain;en:string;th:string}[]=[
 {key:'E',en:'Extraversion',th:'การแสดงออก'},
 {key:'A',en:'Agreeableness',th:'ความเห็นอกเห็นใจ'},
 {key:'C',en:'Conscientiousness',th:'ความมีระเบียบวินัย'},
 {key:'S',en:'Emotional stability',th:'ความมั่นคงทางอารมณ์'},
 {key:'O',en:'Openness',th:'การเปิดรับความคิดใหม่'},
];
export const SCALE:{v:number;en:string;th:string}[]=[
 {v:1,en:'Not at all',th:'ไม่ตรงเลย'},
 {v:2,en:'Not really',th:'ไม่ค่อยตรง'},
 {v:3,en:'Somewhat',th:'ตรงบ้างไม่ตรงบ้าง'},
 {v:4,en:'Mostly',th:'ค่อนข้างตรง'},
 {v:5,en:'Exactly',th:'ตรงที่สุด'},
];
