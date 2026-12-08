export interface HrSop {id:number;titleEn:string;titleTh:string;body:string;bodyEn:string;version:number;sortOrder:number;active:boolean;updatedAt:string;accepted:number;missing:string[]}
export interface HrRole {role:string;timeShare:number}
export interface HrPerson {id:string;code:string;name:string;nickname:string|null;department:string|null;type:'employee'|'intern';careerLevel:'operational'|'manager'|'c_level'|null;managerId:string|null;roles:HrRole[];sopPending:number;workEmail?:string|null}
async function call<T>(init:{view?:string;body?:Record<string,unknown>}):Promise<T>{
 const r=await fetch(init.view?`/api/hr-admin?view=${init.view}`:'/api/hr-admin',{method:init.body?'POST':'GET',cache:'no-store',headers:init.body?{'Content-Type':'application/json'}:undefined,body:init.body?JSON.stringify(init.body):undefined});
 const b=await r.json().catch(()=>({error:'HR service unavailable'}));
 if(!r.ok||!b.ok)throw new Error(b?.error||'HR service unavailable');
 return b as T;
}
export const loadSops=()=>call<{sops:HrSop[]}>({view:'sops'}).then(b=>b.sops);
export const saveSop=(body:{id?:number;version?:number;titleEn:string;titleTh:string;body:string;bodyEn:string;notify:boolean})=>call<{sops:HrSop[];notified:number}>({body:{action:'hr-sop-save',...body}});
export const setSopActive=(id:number,active:boolean)=>call<{sops:HrSop[]}>({body:{action:'hr-sop-active',id,active}}).then(b=>b.sops);
export const loadPeople=()=>call<{people:HrPerson[]}>({view:'people'}).then(b=>b.people.map(p=>({...p,roles:p.roles.map(r=>({...r,timeShare:Number(r.timeShare)}))})));
export const savePerson=(body:{userId:string;careerLevel:string;managerId:string;roles:HrRole[];workEmail?:string})=>call<{people:HrPerson[]}>({body:{action:'hr-people-save',...body}}).then(b=>b.people.map(p=>({...p,roles:p.roles.map(r=>({...r,timeShare:Number(r.timeShare)}))})));
export interface PeopleAlerts {pcEmail:string|null;sickCount:number;sickWindowDays:number;leadNotice:boolean;leadDaysAhead:number;leads:number;leadsWithEmail:number}
export const loadAlerts=()=>call<{alerts:PeopleAlerts}>({view:'alerts'}).then(b=>b.alerts);
export const saveAlerts=(body:{pcEmail:string;sickCount:number;sickWindowDays:number;leadNotice:boolean;leadDaysAhead:number})=>call<{alerts:PeopleAlerts}>({body:{action:'people-alerts-save',...body}}).then(b=>b.alerts);
export interface TravelSettings {officeLat:number|null;officeLng:number|null;radius:number;rate:number;homeCutoff:string;tripKmCap:number;accountingEmail:string|null;departments:string[];payoutNotify?:string|null;motorcycleRate?:number|null}
export interface TravelPerson {id:string;name:string;nickname:string|null;department:string|null;eligible:boolean;override:boolean|null}
export type AdminTrip=import('./travel').TripDetail&{employee:string;department:string|null};
export type AdminTripRow=import('./travel').TripSummary&{employee:string;department:string|null};
export const loadTravelSettings=()=>call<{settings:TravelSettings;people:TravelPerson[]}>({view:'travel'});
export const saveTravelSettings=(body:Partial<Omit<TravelSettings,'accountingEmail'>>&{accountingEmail?:string})=>call<{settings:TravelSettings;people:TravelPerson[]}>({body:{action:'travel-settings-save',...body}});
export const saveTravelAccess=(userId:string,allowed:boolean|null)=>call<{people:TravelPerson[]}>({body:{action:'travel-access-save',userId,allowed}}).then(b=>b.people);
export const routeMapImage=(points:{lat:number;lng:number;label:string}[])=>call<{image:string}>({body:{action:'route-map',points}}).then(b=>b.image);
export const findOffice=(query:string)=>call<{places:import('./travel').Place[]}>({body:{action:'travel-place',query}}).then(b=>b.places);
export const loadTrips=(status:string)=>call<{trips:AdminTripRow[]}>({view:`trips&status=${encodeURIComponent(status)}`}).then(b=>b.trips);
export const loadTrip=(id:number)=>call<{trip:AdminTrip}>({view:`trip&id=${id}`}).then(b=>b.trip);
export const decideTrip=(id:number,decision:'approve'|'reject',note:string)=>call<{trip:AdminTrip}>({body:{action:'travel-decide',id,decision,note}}).then(b=>b.trip);
export interface PayoutLine {id:number;date:string;status:string;clients:string[];km:number;kmAmount:number;receiptAmount:number;total:number;originalsWaiting:number;formEmailedAt?:string|null}
export interface PayoutPerson {userId:string;code:string;name:string;nickname:string|null;department:string|null;trips:number;flagged:number;km:number;kmAmount:number;receiptAmount:number;total:number;paid:number;ready:number;held:number;paperMissing:number;lines:PayoutLine[];formEmailedAt?:string|null}
const numbers=(p:PayoutPerson):PayoutPerson=>({...p,km:Number(p.km),kmAmount:Number(p.kmAmount),receiptAmount:Number(p.receiptAmount),total:Number(p.total),paid:Number(p.paid),ready:Number(p.ready),held:Number(p.held),lines:p.lines.map(l=>({...l,km:Number(l.km),kmAmount:Number(l.kmAmount),receiptAmount:Number(l.receiptAmount),total:Number(l.total)}))});
export const loadPayout=(month:string)=>call<{people:PayoutPerson[]}>({view:`payout&month=${encodeURIComponent(month)}`}).then(b=>b.people.map(numbers));
export const markPayoutPaid=(month:string,userId?:string)=>call<{people:PayoutPerson[];marked:number}>({body:{action:'travel-payout-paid',month,...(userId?{userId}:{})}}).then(b=>({marked:b.marked,people:b.people.map(numbers)}));
export const markTrip=(id:number,mark:'paid'|'received')=>call<{trip:AdminTrip}>({body:{action:'travel-mark',id,mark}}).then(b=>b.trip);
export const attendancePhotoUrl=(id:number,kind:'in'|'out')=>`/api/hr-admin?view=attendance-photo&id=${id}&kind=${kind}`;
export const adminReceiptUrl=(id:string)=>`/api/hr-admin?view=receipt&id=${encodeURIComponent(id)}`;
export interface AttendancePerson {id:string;name:string;department:string|null;type:'employee'|'intern';member:boolean;kind:import('./attendance').AttendanceKind;wfhDays:number[];consentedAt?:string|null}
export type AdminShift=import('./attendance').Shift&{userId:string;employee:string};
export interface AttendanceOverview {from:string;to:string;today:string;settings:import('./attendance').AttendanceSettings&{enabled:boolean;wfhWorkMinutes:number;updatedAt:string;updatedBy:string|null};people:AttendancePerson[];shifts:AdminShift[];fixes:import('./attendance').Fix[]}
export const loadAttendanceOverview=(from='',to='')=>call<AttendanceOverview>({view:`attendance&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`});
export const saveAttendanceOn=(enabled:boolean)=>call<AttendanceOverview>({body:{action:'attendance-settings-save',enabled}});
export const saveAttendancePerson=(userId:string,member:boolean,kind?:import('./attendance').AttendanceKind,wfhDays?:number[])=>call<AttendanceOverview>({body:{action:'attendance-person-save',userId,member,kind,wfhDays}});
export const decideAttendanceFix=(id:number,decision:'approve'|'reject',note='')=>call<AttendanceOverview>({body:{action:'attendance-fix-decide',id,decision,note}});
export interface FormRow {date:string|null;detail:string;amount:number|string|null;remark:string}
export interface ReimbursementForm {formDate:string|null;nameTh:string;nameEn:string;idNo:string;position:string;department:string;bank:string;account:string;approver:string;from:string|null;to:string|null;rows:FormRow[]}
export interface Evidence {n:number;id:string;mime:string;kind:import('./travel').ReceiptKind;date:string;amount:number;merchant:string|null;tripId:number;needsOriginal:boolean;originalReceivedAt:string|null;separate?:boolean;proofs?:{id:string;mime:string}[];proofOf?:number}
export interface FormRoute {id:number;date:string;mode:import('./travel').TravelMode;startFrom:'office'|'home';km:number;amount:number;stops:{id:number;seq:number;clientName:string;lat:number;lng:number}[];points:{kind:import('./travel').TripPoint['kind'];stopId:number|null;lat:number;lng:number}[]}
export interface TravelFormData {tripId?:number;date?:string;month:string;userId:string;code:string;saved:{updatedAt:string;updatedBy:string}|null;form:ReimbursementForm;evidence:Evidence[];payeeMissing:boolean;routes?:FormRoute[];mailTo?:string|null;lastEmail?:{at:string;by:string}|null}
export const formNumbers=(b:TravelFormData):TravelFormData=>({...b,form:{...b.form,rows:b.form.rows.map(r=>({...r,amount:r.amount==null?null:Number(r.amount)}))},evidence:b.evidence.flatMap(e=>[{...e,amount:Number(e.amount)},...(e.proofs??[]).map(p=>({...e,id:p.id,mime:p.mime,amount:Number(e.amount),proofs:[],proofOf:e.n}))])});
export const loadTravelForm=(month:string,userId:string)=>call<TravelFormData>({view:`form&month=${encodeURIComponent(month)}&userId=${encodeURIComponent(userId)}`}).then(formNumbers);
export const saveTravelForm=(month:string,userId:string,data:ReimbursementForm)=>call<TravelFormData>({body:{action:'travel-form-save',month,userId,data}}).then(formNumbers);
export const emailTravelForm=(month:string,userId:string,pdf:string)=>call<{sentTo:string;lastEmail?:{at:string;by:string}|null}>({body:{action:'travel-form-email',month,userId,pdf}});
export const loadTripForm=(tripId:number)=>call<TravelFormData>({view:`trip-form&id=${tripId}`}).then(formNumbers);
export const saveTripForm=(tripId:number,data:ReimbursementForm)=>call<TravelFormData>({body:{action:'travel-trip-form-save',tripId,data}}).then(formNumbers);
export const emailTripForm=(tripId:number,pdf:string)=>call<{sentTo:string;lastEmail?:{at:string;by:string}|null}>({body:{action:'travel-trip-form-email',tripId,pdf}});
export const resetTripForm=(tripId:number)=>call<TravelFormData>({body:{action:'travel-trip-form-reset',tripId}}).then(formNumbers);
export const resetTravelForm=(month:string,userId:string)=>call<TravelFormData>({body:{action:'travel-form-reset',month,userId}}).then(formNumbers);
export type AdminVoiceItem=import('./voice').VoiceItem&{userId:string;name:string;department:string|null;topic:string|null;severity:1|2|3|null;repliedBy:string|null};
export interface SurveyResponse {userId:string;name:string;department:string|null;aboutId:string|null;about:string|null;x:number;y:number;at:string;prev:import('./voice').Point|null}
export type AdminSurvey=import('./voice').SurveyInfo&{invited:number;rounds:number;round:{id:number;openedAt:string;openedBy:string|null;closedAt:string|null;answered:number}|null;responses:SurveyResponse[];average:import('./voice').Point|null};
export interface VoiceOverview {scores:boolean;settings:{enabled:boolean;updatedAt:string;updatedBy:string|null};people:{id:string;name:string;department:string|null;tester:boolean}[];feedback:AdminVoiceItem[];surveys:AdminSurvey[]}
const voiceNumbers=(o:VoiceOverview):VoiceOverview=>({...o,surveys:o.surveys.map(s=>({...s,invited:Number(s.invited),rounds:Number(s.rounds),round:s.round?{...s.round,answered:Number(s.round.answered)}:null,average:s.average?{x:Number(s.average.x),y:Number(s.average.y)}:null,responses:s.responses.map(r=>({...r,x:Number(r.x),y:Number(r.y),prev:r.prev?{x:Number(r.prev.x),y:Number(r.prev.y)}:null}))}))});
const voiceCall=(body?:Record<string,unknown>)=>call<VoiceOverview>(body?{body}:{view:'voice'}).then(voiceNumbers);
export const loadVoiceOverview=()=>voiceCall();
export const saveVoiceOn=(enabled:boolean)=>voiceCall({action:'voice-settings-save',enabled});
export const saveVoiceTester=(userId:string,tester:boolean)=>voiceCall({action:'voice-tester-save',userId,tester});
export const setVoiceTopic=(ids:number[],topic:string,severity:number|null)=>voiceCall({action:'voice-topic',ids,topic,severity});
export const replyVoice=(ids:number[],status:string,reply:string)=>voiceCall({action:'voice-reply',ids,status,reply});
export const openSurveyRound=(code:string)=>voiceCall({action:'voice-round-open',code});
export const closeSurveyRound=(code:string)=>voiceCall({action:'voice-round-close',code});
export type SurveyDraft=Pick<import('./voice').SurveyInfo,'code'|'titleEn'|'titleTh'|'xEn'|'xTh'|'yEn'|'yTh'|'questions'>;
export const saveSurvey=(d:SurveyDraft)=>voiceCall({action:'voice-survey-save',...d});
