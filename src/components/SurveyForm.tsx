import {useRef} from 'react';
import {Check,CheckCircle2,ClipboardList,Loader2,ShieldCheck,X} from 'lucide-react';
import type {Question} from '@/lib/voice';

export interface SurveyFormData {code:string;about:'self'|'lead';titleEn:string;titleTh:string;questions:Question[];lead?:string|null}

const dots:[number,string,{on:string;off:string}][]=[
 [1,'h-12 w-12',{on:'border-rose-500 bg-rose-500 shadow-lg shadow-rose-200',off:'border-rose-400 group-hover:bg-rose-50'}],
 [2,'h-10 w-10',{on:'border-rose-400 bg-rose-400 shadow-lg shadow-rose-100',off:'border-rose-300 group-hover:bg-rose-50'}],
 [3,'h-9 w-9',{on:'border-slate-400 bg-slate-400 shadow-lg shadow-slate-200',off:'border-slate-300 group-hover:bg-slate-50'}],
 [4,'h-10 w-10',{on:'border-emerald-400 bg-emerald-400 shadow-lg shadow-emerald-100',off:'border-emerald-300 group-hover:bg-emerald-50'}],
 [5,'h-12 w-12',{on:'border-emerald-500 bg-emerald-500 shadow-lg shadow-emerald-200',off:'border-emerald-400 group-hover:bg-emerald-50'}],
];
const words:[string,string][]=[['Strongly disagree','ไม่เห็นด้วยมาก'],['Disagree a little','ไม่ค่อยเห็นด้วย'],['Not sure','เฉยๆ'],['Agree a little','ค่อนข้างเห็นด้วย'],['Strongly agree','เห็นด้วยมาก']];
const order=(qs:Question[])=>[...qs].sort((a,b)=>a.axis.localeCompare(b.axis)||a.n-b.n);

export default function SurveyForm({survey,th,answers,onAnswer,onSubmit,onClose,busy=false,preview=false}:{survey:SurveyFormData;th:boolean;answers:Record<string,number>;onAnswer:(key:string,value:number)=>void;onSubmit?:()=>void;onClose?:()=>void;busy?:boolean;preview?:boolean}){
 const t=(en:string,thai:string)=>th?thai||en:en||thai;
 const refs=useRef<Record<string,HTMLLIElement|null>>({});
 const qs=order(survey.questions);
 const done=qs.filter(q=>answers[`${q.axis}${q.n}`]).length,complete=done===qs.length;
 const pick=(i:number,k:string,v:number)=>{onAnswer(k,v);const next=qs.slice(i+1).find(q=>!answers[`${q.axis}${q.n}`]);if(next)setTimeout(()=>refs.current[`${next.axis}${next.n}`]?.scrollIntoView({behavior:'smooth',block:'center'}),180);};
 return <div className="flex min-h-full flex-col bg-slate-50">
  <div className="relative overflow-hidden bg-linear-to-br/srgb from-violet-500 via-indigo-600 to-sky-600 px-5 pt-5 pb-6 text-white">
   <span className="pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-white/10"/>
   <span className="pointer-events-none absolute -bottom-12 left-6 h-28 w-28 rounded-full bg-white/5"/>
   <div className="relative flex items-start justify-between gap-3">
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold backdrop-blur-sm"><ClipboardList className="h-3.5 w-3.5"/>{t(`${qs.length} questions · 2 min`,`${qs.length} ข้อ · 2 นาที`)}</span>
    {onClose&&<button type="button" aria-label={t('Close','ปิด')} onClick={onClose} className="rounded-full bg-white/15 p-1.5 backdrop-blur-sm"><X className="h-4 w-4"/></button>}
   </div>
   <h2 className="relative mt-3 text-2xl leading-tight font-extrabold">{t(survey.titleEn,survey.titleTh)}</h2>
   {survey.about==='lead'&&<p className="relative mt-1 text-sm text-indigo-50">{survey.lead?t(`About ${survey.lead}`,`เกี่ยวกับ ${survey.lead}`):t('About your team lead','เกี่ยวกับหัวหน้าของคุณ')}</p>}
   <div className="relative mt-4 flex items-center gap-3">
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white transition-all duration-300" style={{width:`${qs.length?done/qs.length*100:0}%`}}/></div>
    <span className="text-xs font-bold tabular-nums">{done}/{qs.length}</span>
   </div>
  </div>
  <p className="mx-4 -mt-3 flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 text-[12px] font-medium text-slate-600 shadow-sm ring-1 ring-slate-100 relative">
   <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-600"/>
   {survey.about==='lead'?t('HR, admin and the CEO see your answers. Your lead only sees the team average, never your name.','HR แอดมิน และ CEO เห็นคำตอบของคุณ หัวหน้าเห็นเฉพาะค่าเฉลี่ยของทีม ไม่เห็นชื่อคุณ'):t('Only HR, admin and the CEO see your answers. This is not a grade.','เฉพาะ HR แอดมิน และ CEO เท่านั้นที่เห็นคำตอบ และไม่ใช่การให้คะแนน')}
  </p>
  <ol className="flex-1 space-y-3 px-4 pt-4 pb-4">{qs.map((q,i)=>{const k=`${q.axis}${q.n}`,v=answers[k];return <li key={k} ref={el=>{refs.current[k]=el;}} className={`rounded-2xl bg-white p-4 shadow-sm ring-1 transition ${v?'ring-indigo-200':'ring-slate-100'}`}>
   <div className="flex items-start gap-3">
    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold transition ${v?'bg-indigo-600 text-white':'bg-slate-100 text-slate-500'}`}>{v?<Check className="h-4 w-4"/>:i+1}</span>
    <p className="pt-0.5 text-[15px] leading-snug font-semibold text-slate-800">{t(q.en,q.th)}</p>
   </div>
   <div className="mt-4" role="radiogroup" aria-label={t(q.en,q.th)}>
    <div className="flex items-center justify-between px-1">{dots.map(([n,size,tone])=>{const on=v===n;return <button key={n} type="button" role="radio" aria-checked={on} aria-label={`${n} · ${t(words[n-1][0],words[n-1][1])}`} onClick={()=>pick(i,k,n)} className="group grid h-12 w-12 shrink-0 place-items-center rounded-full p-0">
     <span className={`grid place-items-center rounded-full border-2 transition duration-200 group-active:scale-90 ${size} ${on?tone.on:`bg-white ${tone.off}`}`}>{on&&<Check className="h-5 w-5 text-white" strokeWidth={3}/>}</span>
    </button>;})}</div>
    <div className="mt-2 flex items-start justify-between text-[11px] font-bold"><span className="text-rose-500">{t('Disagree','ไม่เห็นด้วย')}</span><span className={`text-center transition ${v?'text-slate-700':'text-transparent'}`}>{v?t(words[v-1][0],words[v-1][1]):'·'}</span><span className="text-emerald-600">{t('Agree','เห็นด้วย')}</span></div>
   </div>
  </li>;})}</ol>
  <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
   <button type="button" disabled={preview||busy||!complete} onClick={onSubmit} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-violet-500 to-indigo-600 py-3.5 font-extrabold text-white shadow-lg shadow-indigo-200 transition active:scale-[0.98] disabled:opacity-50 disabled:shadow-none">{busy?<Loader2 className="h-5 w-5 animate-spin"/>:<CheckCircle2 className="h-5 w-5"/>}{complete?t('Submit','ส่งคำตอบ'):t(`Answer all ${qs.length} to submit`,`ตอบให้ครบ ${qs.length} ข้อเพื่อส่ง`)}</button>
  </div>
 </div>;
}
