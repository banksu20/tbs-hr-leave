import {useEffect,useState} from 'react';
import {CheckCircle2,Loader2,Pencil,X} from 'lucide-react';
import SurveyForm from '@/components/SurveyForm';
import {useDashboardText} from '@/hooks/useDashboardText';
import type {SurveyDraft} from '@/lib/hrAdmin';
import type {Question} from '@/lib/voice';

const field='w-full rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-sm focus:border-indigo-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-200';
const slots=(qs:Question[])=>(['x','y'] as const).flatMap(axis=>[1,2,3].map(n=>qs.find(q=>q.axis===axis&&q.n===n)??{axis,n,en:'',th:''}));

export function SurveyPhone({survey,about,lang,onLang}:{survey:SurveyDraft;about:'self'|'lead';lang:'th'|'en';onLang:(l:'th'|'en')=>void}){
 const dt=useDashboardText();
 const [answers,setAnswers]=useState<Record<string,number>>({});
 return <div>
  <div className="mb-2 flex items-center justify-between gap-2">
   <p className="text-xs font-bold text-slate-500">{dt('What staff see in LINE')}</p>
   <div className="flex rounded-full bg-slate-100 p-0.5 text-[11px] font-bold">{(['th','en'] as const).map(l=><button key={l} type="button" aria-pressed={lang===l} onClick={()=>onLang(l)} className={`rounded-full px-2.5 py-1 ${lang===l?'bg-white text-slate-900 shadow-xs':'text-slate-500'}`}>{l==='th'?'ไทย':'EN'}</button>)}</div>
  </div>
  <div className="mx-auto w-full max-w-[360px] rounded-[2.4rem] bg-slate-900 p-2.5 shadow-2xl ring-1 ring-slate-800">
   <div className="relative h-[600px] overflow-y-auto overscroll-contain rounded-[1.9rem] bg-slate-50">
    <SurveyForm survey={{...survey,about}} th={lang==='th'} answers={answers} onAnswer={(k,v)=>setAnswers(a=>({...a,[k]:v}))} preview/>
   </div>
  </div>
  <p className="mt-2 text-center text-[11px] text-slate-400">{dt('Preview only. Nothing is sent.')}</p>
 </div>;
}

export default function SurveyEditor({survey,about,mode,locked,busy,onSave,onClose}:{survey:SurveyDraft;about:'self'|'lead';mode:'edit'|'preview';locked:boolean;busy:boolean;onSave:(d:SurveyDraft)=>void;onClose:()=>void}){
 const dt=useDashboardText();
 const [d,setD]=useState<SurveyDraft>(()=>({...survey,questions:slots(survey.questions)}));
 const [lang,setLang]=useState<'th'|'en'>('th');
 const [editing,setEditing]=useState(mode==='edit'&&!locked);
 useEffect(()=>{const k=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[onClose]);
 const set=(k:keyof Omit<SurveyDraft,'code'|'questions'>,v:string)=>setD(x=>({...x,[k]:v}));
 const setQ=(i:number,k:'en'|'th',v:string)=>setD(x=>({...x,questions:x.questions.map((q,j)=>j===i?{...q,[k]:v}:q)}));
 const filled=[d.titleEn,d.titleTh,d.xEn,d.xTh,d.yEn,d.yTh].every(v=>v.trim())&&d.questions.every(q=>q.en.trim()&&q.th.trim());
 return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]" onClick={onClose}>
  <div role="dialog" aria-modal="true" aria-label={d.titleEn} onClick={e=>e.stopPropagation()} className={`max-h-[92dvh] w-full overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl ${editing?'max-w-6xl':'max-w-md'}`}>
   <div className="flex items-center justify-between gap-3">
    <p className="flex items-center gap-2 text-lg font-extrabold text-slate-900"><span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-xs text-white">{d.code}</span>{editing?dt('Edit survey'):dt('Preview')}</p>
    <div className="flex items-center gap-2">
     {!editing&&!locked&&<button type="button" onClick={()=>setEditing(true)} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700"><Pencil className="h-3.5 w-3.5"/>{dt('Edit')}</button>}
     <button type="button" aria-label={dt('Close')} onClick={onClose} className="rounded-full bg-slate-100 p-1.5 text-slate-500"><X className="h-4 w-4"/></button>
    </div>
   </div>
   {locked&&<p className="mt-3 rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">{dt('This survey is open. Close it before editing.')}</p>}
   <div className={`mt-4 grid gap-6 ${editing?'lg:grid-cols-[1fr_360px]':''}`}>
    {editing&&<div className="space-y-4">
     <div className="hidden grid-cols-[2rem_1fr_1fr] gap-2 px-4 text-[11px] font-extrabold tracking-wide text-slate-400 uppercase sm:grid"><span/><span>{dt('English')}</span><span>ไทย</span></div>
     <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="grid gap-2 sm:grid-cols-[2rem_1fr_1fr] sm:items-center">
       <span className="text-[11px] font-extrabold text-slate-500 sm:text-center">{dt('Title')}</span>
       <input aria-label="Title EN" value={d.titleEn} maxLength={80} onChange={e=>set('titleEn',e.target.value)} placeholder="English" className={field+' font-bold'}/>
       <input aria-label="Title TH" value={d.titleTh} maxLength={80} onChange={e=>set('titleTh',e.target.value)} placeholder="ไทย" className={field+' font-bold'}/>
      </div>
     </div>
     {(['x','y'] as const).map(axis=><div key={axis} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <div className={`flex items-center gap-3 px-4 py-3 ${axis==='x'?'bg-violet-50':'bg-sky-50'}`}>
       <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-extrabold text-white ${axis==='x'?'bg-violet-500':'bg-sky-500'}`}>{axis==='x'?1:2}</span>
       <span className={`text-xs font-extrabold ${axis==='x'?'text-violet-700':'text-sky-700'}`}>{axis==='x'?dt('Scale 1 name'):dt('Scale 2 name')}</span>
      </div>
      <div className="space-y-3 p-4">
       <div className="grid gap-2 sm:grid-cols-[2rem_1fr_1fr] sm:items-center">
        <span/>
        <input aria-label={`Scale ${axis==='x'?1:2} EN`} value={axis==='x'?d.xEn:d.yEn} maxLength={80} onChange={e=>set(axis==='x'?'xEn':'yEn',e.target.value)} placeholder="English" className={field+' font-semibold'}/>
        <input aria-label={`Scale ${axis==='x'?1:2} TH`} value={axis==='x'?d.xTh:d.yTh} maxLength={80} onChange={e=>set(axis==='x'?'xTh':'yTh',e.target.value)} placeholder="ไทย" className={field+' font-semibold'}/>
       </div>
       {d.questions.map((q,i)=>q.axis===axis&&<div key={`${q.axis}${q.n}`} className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[2rem_1fr_1fr]">
        <span title={dt('Question {0}',[i+1])} className="grid h-7 w-7 place-items-center rounded-full bg-slate-100 text-xs font-extrabold text-slate-600">{i+1}</span>
        <textarea aria-label={`Q${i+1} EN`} rows={2} maxLength={300} value={q.en} onChange={e=>setQ(i,'en',e.target.value)} placeholder="English" className={field+' resize-none'}/>
        <textarea aria-label={`Q${i+1} TH`} rows={2} maxLength={300} value={q.th} onChange={e=>setQ(i,'th',e.target.value)} placeholder="ไทย" className={field+' resize-none'}/>
       </div>)}
      </div>
     </div>)}
     <p className="text-[11px] text-slate-500">{dt('Past results stay. Changes apply to the next round.')}</p>
     <div className="flex gap-2">
      <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-700">{dt('Cancel')}</button>
      <button type="button" disabled={busy||!filled} onClick={()=>onSave({...d,questions:d.questions.map(q=>({...q,en:q.en.trim(),th:q.th.trim()}))})} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<CheckCircle2 className="h-4 w-4"/>}{dt('Save survey')}</button>
     </div>
    </div>}
    <div className={editing?'lg:sticky lg:top-0 lg:self-start':''}><SurveyPhone survey={d} about={about} lang={lang} onLang={setLang}/></div>
   </div>
  </div>
 </div>;
}
