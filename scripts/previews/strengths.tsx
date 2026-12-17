import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import liff from '@line/liff';
import Assessments from '../../src/pages/Assessments';
import {LanguageProvider,useLanguage} from '../../src/hooks/useLanguage';
import sql from '../../n8n/sql/127_assessments.sql?raw';
import en from '../../n8n/sql/133_bigfive_english.sql?raw';
import once from '../../n8n/sql/134_bigfive_once.sql?raw';
import '../../src/index.css';
(liff as unknown as {getAccessToken:()=>string;isInClient:()=>boolean}).getAccessToken=()=>'preview';
(liff as unknown as {isInClient:()=>boolean}).isInClient=()=>false;
const step=new URLSearchParams(location.search).get('step')||'consent';
const items=[...sql.matchAll(/\((\d+),'[A-Z]\d+','[SECOA]',-?1,'([^']+)'\)/g)].map(m=>({n:Number(m[1]),th:m[2]})).sort((a,b)=>a.n-b.n);
const enMap=new Map([...en.matchAll(/\((\d+),'((?:[^']|'')+)'\)/g)].map(m=>[Number(m[1]),m[2].replace(/''/g,"'")]));
for(const i of items)(i as {en?:string}).en=enMap.get(i.n);
const oejtsItems=[...once.matchAll(/\((\d+),'((?:[^']|'')+)','((?:[^']|'')+)','((?:[^']|'')+)','((?:[^']|'')+)','[A-Z]{2}',-?1\)/g)].map(m=>({n:Number(m[1]),leftEn:m[2].replace(/''/g,"'"),rightEn:m[3].replace(/''/g,"'"),leftTh:m[4],rightTh:m[5]}));
const oejtsDone={type:'ENFJ',scores:{IE:30,SN:27,FT:17,JP:14},takenAt:new Date().toISOString()};
const strengths=[...sql.matchAll(/\('([a-z_]+)',\d+,'([^']+)','([^']+)'\)/g)].map(m=>({key:m[1],en:m[2],th:m[3]}));
const now=new Date().toISOString();
let s:Record<string,unknown>={ok:true,access:step!=='closed',consent:step==='consent'||step==='closed'?null:{givenAt:now},strengths,
 bigfive:step==='done'?{scores:{E:3.4,A:4.1,C:3.9,S:3.2,O:4.4},takenAt:now}:null,
 oejts:step==='done'?oejtsDone:null,oejtsItems:step==='quiz'||step==='oejts'?oejtsItems:null,oejtsLocked:step==='locked',locked:step==='locked',
 via:step==='done'?{top5:strengths.slice(0,5).map(x=>x.key),savedAt:now}:null,items:step==='quiz'?items:null};
const realFetch=window.fetch.bind(window);
window.fetch=async(input,init)=>{
 if(!String(input).includes('/api/assess'))return realFetch(input,init);
 await new Promise(r=>setTimeout(r,200));
 const b=init?.body?JSON.parse(String(init.body)):null;
 if(b?.action==='consent')s={...s,consent:{givenAt:now},items,oejtsItems};
 if(b?.action==='oejts')s={...s,oejts:oejtsDone,oejtsItems:null};
 if(b?.action==='bigfive')s={...s,bigfive:{scores:{E:3.4,A:4.1,C:3.9,S:3.2,O:4.4},takenAt:now},items:null};
 if(b?.action==='via')s={...s,via:{top5:b.top5,savedAt:now}};
 if(b?.action==='withdraw')s={...s,consent:null,bigfive:null,via:null,oejts:null,items:null,oejtsItems:null,locked:true,oejtsLocked:true};
 return new Response(JSON.stringify(s),{headers:{'Content-Type':'application/json'}});
};
export function Preview(){
 const {toggleLanguage,language}=useLanguage();
 return <><div className="flex flex-wrap items-center justify-between gap-2 bg-amber-100 p-3 text-sm"><span>Local demo · no live changes</span><span className="flex gap-3">{['closed','consent','quiz','done','locked'].map(t=><a key={t} href={`?step=${t}`} className={step===t?'font-bold underline':''}>{t}</a>)}<button onClick={toggleLanguage} className="underline">{language==='en'?'ภาษาไทย':'EN'}</button></span></div>
  <MemoryRouter><Assessments/></MemoryRouter></>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><Preview/></LanguageProvider>);
