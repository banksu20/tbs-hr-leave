import liff from '@line/liff';
export type VoiceStatus='new'|'received'|'in_progress'|'done'|'not_doing';
export interface VoiceItem {id:number;body:string;status:VoiceStatus;reply:string|null;repliedAt:string|null;seen:boolean;createdAt:string}
export interface Question {axis:'x'|'y';n:number;en:string;th:string}
export interface SurveyInfo {code:'O1'|'G2'|'M1'|'M3';about:'self'|'lead';titleEn:string;titleTh:string;xEn:string;xTh:string;yEn:string;yTh:string;questions:Question[]}
export interface Point {x:number;y:number}
export type OpenSurvey=SurveyInfo&{roundId:number;openedAt:string;lead:string|null;mine:(Point&{at:string})|null};
export interface Colleague {id:string;name:string;department:string|null}
export interface Thanks {received:{id:number;from:string;note:string;at:string}[];sent:{id:number;to:string;note:string;at:string}[];monthReceived:number}
export interface MonthSummary {month:string;body:string;publishedAt:string}
export interface MyMatrix {code:string;titleEn:string;titleTh:string;hEn:string;hTh:string;vEn:string;vTh:string;boxes:Record<'A'|'B'|'C'|'D',{en:string;th:string}>;path:{roundId:number;openedAt:string;h:number;v:number}[];goal:{h:number;v:number;note:string|null}|null}
export interface VoiceState {access:boolean;feedback?:VoiceItem[];surveys?:OpenSurvey[];team?:(Point&{roundId:number;count:number})|null;colleagues?:Colleague[];thanks?:Thanks;summary?:MonthSummary|null;matrices?:MyMatrix[]}
const point=<T extends Point>(p:T):T=>({...p,x:Number(p.x),y:Number(p.y)});
const clean=(s:VoiceState):VoiceState=>({...s,surveys:s.surveys?.map(v=>({...v,mine:v.mine?point(v.mine):null})),team:s.team?point(s.team):null});
async function call(body?:Record<string,unknown>):Promise<VoiceState>{
 const t=liff.getAccessToken();if(!t)throw new Error('Please open this page in LINE.');
 const r=await fetch('/api/voice',{method:body?'POST':'GET',headers:{Authorization:`Bearer ${t}`,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const b=await r.json().catch(()=>({error:'Service unavailable'}));
 if(!r.ok||!b.ok)throw new Error(b?.error||'Service unavailable');
 return clean(b as VoiceState);
}
export const loadVoice=()=>call();
export const sendFeedback=(body:string)=>call({action:'send',body});
export const thankColleague=(toUserId:string,note:string)=>call({action:'thank',toUserId,note});
export const markRepliesSeen=()=>call({action:'seen'});
export const answerSurvey=(roundId:number,x:number[],y:number[])=>call({action:'answer',roundId,x,y});
export const quadrant=(p:Point)=>p.y>=3?(p.x>=3?'D':'B'):(p.x>=3?'C':'A');
