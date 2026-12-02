import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import liff from '@line/liff';
import Voice from '../../src/pages/Voice';
import VoiceAdmin from '../../src/components/ceo/VoiceAdmin';
import {LanguageProvider,useLanguage} from '../../src/hooks/useLanguage';
import '../../src/index.css';
(liff as unknown as {getAccessToken:()=>string}).getAccessToken=()=>'preview';
const params=new URLSearchParams(location.search);
const realFetch=window.fetch.bind(window);
const json=(body:unknown,status=200)=>new Response(JSON.stringify(status===200?{ok:true,...(body as object)}:body),{status,headers:{'Content-Type':'application/json'}});
const ago=(d:number)=>new Date(Date.now()-d*864e5).toISOString();
const q=(code:string,pairs:[string,string][])=>pairs.map(([en,th],i)=>({axis:i<3?'x':'y',n:i%3+1,en,th}));
const surveys=[
 {code:'O1',about:'self',titleEn:'How TBS works',titleTh:'TBS ทำงานแบบไหน',xEn:'Structure',xTh:'ความเป็นระบบ',yEn:'Decentralisation',yTh:'การกระจายอำนาจ',questions:q('O1',[['Our team has clear steps for the main work.','ทีมมีขั้นตอนการทำงานหลักที่ชัดเจน'],['I know who is responsible for each task.','ฉันรู้ว่างานแต่ละอย่างใครเป็นคนรับผิดชอบ'],['Work still runs smoothly when someone is away.','งานยังเดินต่อได้ แม้มีคนไม่อยู่'],['I can make decisions in my work without waiting for my lead.','ฉันตัดสินใจเรื่องงานของตัวเองได้ โดยไม่ต้องรอหัวหน้า'],['My lead sets the goal and lets the team choose how.','หัวหน้าบอกเป้าหมาย แล้วให้ทีมเลือกวิธีทำเอง'],['I can suggest and try new ways of working.','ฉันเสนอและลองวิธีทำงานใหม่ๆ ได้']])},
 {code:'G2',about:'lead',titleEn:'My team lead',titleTh:'หัวหน้าของฉัน',xEn:'Trust',xTh:'ความไว้ใจ',yEn:'Coaching',yTh:'การโค้ช',questions:q('G2',[['I can tell my lead about problems without worry.','ฉันบอกปัญหากับหัวหน้าได้โดยไม่ต้องกังวล'],['My lead keeps their word.','หัวหน้าทำตามที่พูดไว้'],['My lead stands up for the team.','หัวหน้าปกป้องและสนับสนุนทีม'],['My lead gives me useful feedback on my work.','หัวหน้าให้คำแนะนำเรื่องงานที่เอาไปใช้ได้จริง'],['My lead helps me learn new skills.','หัวหน้าช่วยให้ฉันได้เรียนรู้ทักษะใหม่'],['My lead talks with me about my goals.','หัวหน้าคุยกับฉันเรื่องเป้าหมายของฉัน']])},
 {code:'M1',about:'self',titleEn:'AI readiness',titleTh:'ความพร้อมใช้ AI',xEn:'Will to learn',xTh:'ความอยากเรียนรู้',yEn:'AI skill',yTh:'ทักษะใช้ AI',questions:q('M1',[['I want to learn new AI tools.','ฉันอยากเรียนรู้เครื่องมือ AI ใหม่ๆ'],['I make time to practise new skills.','ฉันแบ่งเวลาฝึกทักษะใหม่'],['I would join an AI course or workshop if offered.','ถ้ามีคอร์สหรือเวิร์กช็อป AI ฉันอยากเข้าร่วม'],['I use AI tools in my work every week.','ฉันใช้เครื่องมือ AI ในงานทุกสัปดาห์'],['I can write prompts that get the result I need.','ฉันเขียนคำสั่งให้ AI ได้ผลลัพธ์ตามที่ต้องการ'],['I check AI output before I use it.','ฉันตรวจผลจาก AI ก่อนนำไปใช้เสมอ']])},
 {code:'M3',about:'self',titleEn:'Results and helping',titleTh:'ผลงานและการช่วยเหลือกัน',xEn:'Helping others',xTh:'การช่วยเหลือกัน',yEn:'Results',yTh:'ผลงาน',questions:q('M3',[['I help teammates when they are stuck.','ฉันช่วยเพื่อนร่วมทีมเมื่อเขาติดปัญหา'],['I share what I know with the team.','ฉันแบ่งปันความรู้ให้ทีม'],['I cover for others when they are away.','ฉันช่วยดูแลงานแทนเมื่อเพื่อนไม่อยู่'],['I finish my work on time.','ฉันส่งงานตรงเวลา'],['Clients are happy with my work.','ลูกค้าพอใจกับงานของฉัน'],['I reach the goals set for me.','ฉันทำได้ตามเป้าหมายที่ตั้งไว้']])},
];
const people=[['ploy','Ploy Dee (Ploy)','SEO'],['yai','Yai Two (Yai)','SEO'],['zee','Zee Three (Zee)','SEO'],['lek','Lek Lead (Lek)','SEO'],['oh','Other One (Oh)','Sales'],['mint','Mint Kay (Mint)','Content']].map(([id,name,department])=>({id,name,department,tester:['ploy','lek'].includes(id)}));
const name=(id:string)=>people.find(p=>p.id===id)!.name,dept=(id:string)=>people.find(p=>p.id===id)!.department;
let enabled=false,seq=10,rid=3;
const items=[
 {id:1,userId:'ploy',body:'The office aircon is too cold in the afternoon.',topic:'Aircon',severity:2,status:'in_progress',reply:'We asked the building to set it to 25°C.',repliedBy:'hr',repliedAt:ago(1),seen:false,createdAt:ago(4)},
 {id:2,userId:'yai',body:'Meeting room is freezing, please fix the aircon.',topic:'Aircon',severity:2,status:'in_progress',reply:'We asked the building to set it to 25°C.',repliedBy:'hr',repliedAt:ago(1),seen:true,createdAt:ago(3)},
 {id:3,userId:'zee',body:'Could we have a short AI tools workshop each month?',topic:null,severity:null,status:'new',reply:null,repliedBy:null,repliedAt:null,seen:false,createdAt:ago(0.2)},
 {id:4,userId:'oh',body:'Parking near the office is hard to find for client visits.',topic:'Parking',severity:1,status:'received',reply:null,repliedBy:null,repliedAt:null,seen:false,createdAt:ago(6)},
 {id:5,userId:'mint',body:'Thank you for the new monitors!',topic:'Equipment',severity:null,status:'done',reply:'Glad they help!',repliedBy:'hr',repliedAt:ago(10),seen:true,createdAt:ago(12)},
];
const rounds:Record<string,{id:number;openedAt:string;openedBy:string;closedAt:string|null}>={M1:{id:2,openedAt:ago(5),openedBy:'hr',closedAt:null},G2:{id:3,openedAt:ago(2),openedBy:'hr',closedAt:null}};
const responses:{round:number;userId:string;aboutId:string|null;x:number;y:number;at:string}[]=[
 {round:2,userId:'yai',aboutId:null,x:4.3,y:2,at:ago(4)},{round:2,userId:'zee',aboutId:null,x:2,y:2.3,at:ago(3)},{round:2,userId:'lek',aboutId:null,x:4.7,y:4.3,at:ago(3)},{round:2,userId:'oh',aboutId:null,x:2.7,y:4,at:ago(2)},
 {round:3,userId:'yai',aboutId:'lek',x:4.3,y:3,at:ago(1)},{round:3,userId:'zee',aboutId:'lek',x:3.7,y:2.7,at:ago(1)},{round:3,userId:'ploy',aboutId:'lek',x:4,y:3.3,at:ago(1)},
];
const prev:Record<string,{x:number;y:number}>={yai:{x:3.3,y:1.3},lek:{x:4,y:3.7}};
const mineFeedback=()=>items.filter(i=>i.userId==='ploy').sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(({id,body,status,reply,repliedAt,seen,createdAt})=>({id,body,status,reply,repliedAt,seen,createdAt}));
const state=()=>({access:true,feedback:mineFeedback(),surveys:surveys.filter(s=>rounds[s.code]&&!rounds[s.code].closedAt).map(s=>{const r=rounds[s.code];const m=responses.find(x=>x.round===r.id&&x.userId==='ploy');return {...s,roundId:r.id,openedAt:r.openedAt,lead:s.about==='lead'?'Lek Lead (Lek)':null,mine:m?{x:m.x,y:m.y,at:m.at}:null};}),team:params.get('as')==='lead'?{roundId:3,count:3,x:4,y:3}:null});
const overview=()=>({scores:params.get('as')!=='admin',settings:{enabled,updatedAt:ago(1),updatedBy:'hr'},people,
 feedback:items.map(i=>({...i,name:name(i.userId),department:dept(i.userId)})),
 surveys:surveys.map(s=>{const r=rounds[s.code];const rs=r?responses.filter(x=>x.round===r.id):[];return {...s,invited:s.about==='lead'?4:6,rounds:r?1:0,round:r?{...r,answered:rs.length}:null,
  responses:params.get('as')==='admin'?[]:rs.map(x=>({userId:x.userId,name:name(x.userId),department:dept(x.userId),aboutId:x.aboutId,about:x.aboutId?name(x.aboutId):null,x:x.x,y:x.y,at:x.at,prev:s.about==='self'?prev[x.userId]??null:null})),
  average:rs.length?{x:rs.reduce((a,x)=>a+x.x,0)/rs.length,y:rs.reduce((a,x)=>a+x.y,0)/rs.length}:null};})});
window.fetch=async(input,init)=>{
 const url=String(input);if(!url.startsWith('/api/'))return realFetch(input,init);
 const b=init?.body?JSON.parse(String(init.body)):null;await new Promise(r=>setTimeout(r,250));
 if(url.startsWith('/api/voice')){
  if(params.get('access')==='no')return json({access:false});
  if(!b)return json(state());
  if(b.action==='send')items.push({id:++seq,userId:'ploy',body:b.body,topic:null,severity:null,status:'new',reply:null,repliedBy:null,repliedAt:null,seen:false,createdAt:new Date().toISOString()});
  if(b.action==='seen')items.forEach(i=>{if(i.userId==='ploy'&&i.reply)i.seen=true;});
  if(b.action==='answer'){const avg=(a:number[])=>Math.round(a.reduce((s,v)=>s+v,0)/3*100)/100;const i=responses.findIndex(x=>x.round===b.roundId&&x.userId==='ploy');const row={round:b.roundId,userId:'ploy',aboutId:b.roundId===3?'lek':null,x:avg(b.x),y:avg(b.y),at:new Date().toISOString()};if(i>=0)responses[i]=row;else responses.push(row);}
  return json(state());
 }
 if(url.startsWith('/api/hr-admin')){
  if(!b)return json(overview());
  if(b.action==='voice-settings-save')enabled=b.enabled;
  if(b.action==='voice-tester-save')people.find(p=>p.id===b.userId)!.tester=b.tester;
  if(b.action==='voice-topic')items.filter(i=>b.ids.includes(i.id)).forEach(i=>{if(b.topic)i.topic=b.topic;if('severity' in b)i.severity=b.severity;if(i.status==='new')i.status='received';});
  if(b.action==='voice-reply')items.filter(i=>b.ids.includes(i.id)).forEach(i=>{i.status=b.status;if(b.reply){i.reply=b.reply;i.repliedBy='hr';i.repliedAt=new Date().toISOString();i.seen=false;}});
  if(b.action==='voice-round-open')rounds[b.code]={id:++rid,openedAt:new Date().toISOString(),openedBy:'hr',closedAt:null};
  if(b.action==='voice-round-close')rounds[b.code].closedAt=new Date().toISOString();
  if(b.action==='voice-survey-save'){const i=surveys.findIndex(x=>x.code===b.code);const {action:_,...rest}=b;surveys[i]={...surveys[i],...rest};}
  return json(overview());
 }
 return json({ok:false,error:'Unknown demo call'},404);
};
export function Preview(){
 const {toggleLanguage,language}=useLanguage();
 const [tab,setTab]=useState(params.get('tab')||'phone');
 return <><div className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 p-3 text-sm"><span>Local demo · no live changes</span><span className="flex gap-3">{['phone','dashboard'].map(t=><button key={t} onClick={()=>setTab(t)} className={tab===t?'font-bold underline':''}>{t}</button>)}<button onClick={toggleLanguage} className="underline">{language==='th'?'EN':'TH'}</button></span></div>
  {tab==='phone'?<div className="mx-auto max-w-md"><MemoryRouter><Voice/></MemoryRouter></div>:<div className="min-h-screen bg-slate-100"><div className="mx-auto max-w-4xl p-6"><VoiceAdmin/></div></div>}</>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Preview/></LanguageProvider>);
