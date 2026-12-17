import {useCallback,useEffect,useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,CheckCircle2,ExternalLink,Loader2,ShieldCheck,Sparkles,Trash2} from 'lucide-react';
import {useLanguage} from '@/hooks/useLanguage';
import {DOMAINS,SCALE,typeOf,giveConsent,loadAssess,saveVia,sendBigFive,withdrawConsent,type AssessState} from '@/lib/assess';

const shell='rounded-3xl bg-white shadow-md shadow-slate-200/60',card=shell+' p-5';
const DRAFT='tbs-bigfive-draft',PAGE=10;
const readDraft=():Record<string,number>=>{try{return JSON.parse(localStorage.getItem(DRAFT)||'{}');}catch{return {};}};

export default function Assessments(){
 const navigate=useNavigate();
 const {language}=useLanguage();const th=language==='th';
 const text=useCallback((en:string,thai:string)=>th?thai:en,[th]);
 const [state,setState]=useState<AssessState|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[testing,setTesting]=useState(false),[page,setPage]=useState(0),[answers,setAnswers]=useState<Record<string,number>>(readDraft),[picks,setPicks]=useState<string[]|null>(null);
 useEffect(()=>{loadAssess().then(setState).catch(e=>setError((e as Error).message));},[]);
 useEffect(()=>{localStorage.setItem(DRAFT,JSON.stringify(answers));},[answers]);
 const run=async(key:string,fn:()=>Promise<AssessState>)=>{setBusy(key);setError('');try{const s=await fn();setState(s);return s;}catch(e){setError((e as Error).message);return null;}finally{setBusy('');}};
 const items=useMemo(()=>state?.items??[],[state]);
 const pageItems=items.slice(page*PAGE,(page+1)*PAGE);
 const pages=Math.max(1,Math.ceil(items.length/PAGE));
 const done=items.filter(i=>answers[i.n]).length;
 const pageDone=pageItems.every(i=>answers[i.n]);
 const strengths=state?.strengths??[];
 const name=(k:string)=>{const s=strengths.find(x=>x.key===k);return s?text(s.en,s.th):k;};
 const chosen=picks??state?.via?.top5??[];
 const toggle=(k:string)=>{const cur=[...chosen];const i=cur.indexOf(k);if(i>=0)cur.splice(i,1);else if(cur.length<5)cur.push(k);setPicks(cur);};
 const submit=async()=>{if(await run('bigfive',()=>sendBigFive(answers))){localStorage.removeItem(DRAFT);setAnswers({});setTesting(false);}};
 const via=async()=>{if(await run('via',()=>saveVia(chosen)))setPicks(null);};
 const withdraw=async()=>{if(!confirm(text('Delete all your results?','ลบผลทั้งหมดของคุณ?')))return;if(await run('withdraw',withdrawConsent)){localStorage.removeItem(DRAFT);setAnswers({});setPicks(null);setTesting(false);}};
 const alert=error&&<p role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span></p>;

 return <main className="min-h-dvh bg-slate-100 pb-10">
  <header className="relative overflow-hidden bg-linear-to-br/srgb from-amber-400 via-orange-500 to-rose-500 px-5 pt-5 pb-20 text-white">
   <div className="relative md:mx-auto md:max-w-2xl">
    <button type="button" onClick={()=>testing?setTesting(false):navigate('/')} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pr-3.5 pl-2.5 text-sm font-semibold backdrop-blur-sm"><ArrowLeft className="h-4 w-4"/>{text('Back','กลับ')}</button>
    <h1 className="mt-5 flex items-center gap-2 text-3xl font-extrabold"><Sparkles className="h-7 w-7"/>{text('Your strengths','จุดแข็งของคุณ')}</h1>
    <p className="mt-1 text-sm text-orange-50">{text('Not a grade. Not for pay.','ไม่ใช่เกรด ไม่เกี่ยวกับเงินเดือน')}</p>
   </div>
  </header>
  <section className="relative -mt-12 space-y-4 px-4 md:mx-auto md:max-w-2xl">
   {state===null&&!error&&<div className={card+' flex items-center gap-3 text-slate-500'}><Loader2 className="h-5 w-5 animate-spin text-orange-500"/>{text('Loading…','กำลังโหลด…')}</div>}
   {!testing&&alert}
   {state&&!state.access&&<div className={card+' text-center'}>
    <p className="text-lg font-bold text-slate-900">{text('Not open yet','ยังไม่เปิดใช้งาน')}</p>
    <p className="mt-1 text-sm text-slate-500">{text('HR will let you know.','HR จะแจ้งให้ทราบ')}</p>
   </div>}

   {state?.access&&!state.consent&&<div className={card}>
    <h2 className="flex items-center gap-2 font-bold text-slate-900"><ShieldCheck className="h-4 w-4 text-emerald-600"/>{text('Before you start','ก่อนเริ่ม')}</h2>
    <ul className="mt-3 space-y-2 text-sm text-slate-700">
     <li>• {text('We save your answers to 60 short questions and your top 5 VIA strengths.','เราเก็บคำตอบ 60 ข้อ และจุดแข็ง VIA 5 อันดับแรกของคุณ')}</li>
     <li>• {text('Used to plan your growth and work. Never for pay or grades.','ใช้วางแผนการเติบโตและงานของคุณ ไม่ใช้ตัดสินเงินเดือนหรือเกรด')}</li>
     <li>• {text('Only you, HR and admin see it.','เห็นเฉพาะคุณ HR และแอดมิน')}</li>
     <li>• {text('Deleted when you leave, or any time you ask.','ลบเมื่อคุณลาออก หรือเมื่อคุณขอ')}</li>
    </ul>
    <button type="button" disabled={!!busy} onClick={()=>void run('consent',giveConsent)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-orange-500 to-rose-500 py-3.5 font-extrabold text-white shadow-lg shadow-orange-200 disabled:opacity-50">{busy==='consent'?<Loader2 className="h-5 w-5 animate-spin"/>:<CheckCircle2 className="h-5 w-5"/>}{text('I agree','ยินยอม')}</button>
   </div>}

   {state?.access&&state.consent&&testing&&!!items.length&&<div className={card}>
    <div className="flex items-center justify-between"><h2 className="font-bold text-slate-900">{text('How much is this like you?','ข้อความนี้ตรงกับคุณแค่ไหน')}</h2><span className="text-xs font-bold text-slate-500">{done}/{items.length}</span></div>
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{width:`${(done/items.length)*100}%`}}/></div>
    {!th&&pageItems.some(i=>!i.en)&&<p className="mt-2 text-[11px] text-slate-500">Some questions are in Thai.</p>}
    <ol className="mt-4 space-y-4">{pageItems.map(i=><li key={i.n}>
     <p className="text-[15px] font-semibold text-slate-800">{i.en?text(`I ${i.en.charAt(0).toLowerCase()}${i.en.slice(1)}`,i.th):i.th}</p>
     <div className="mt-2 grid grid-cols-5 gap-1.5">{SCALE.map(s=><button key={s.v} type="button" aria-pressed={answers[i.n]===s.v} onClick={()=>setAnswers(a=>({...a,[i.n]:s.v}))} className={`rounded-xl px-1 py-2 text-center ${answers[i.n]===s.v?'bg-orange-500 text-white':'bg-slate-100 text-slate-600'}`}><span className="block text-base font-extrabold">{s.v}</span><span className="block text-[10px] leading-tight">{text(s.en,s.th)}</span></button>)}</div>
    </li>)}</ol>
    {alert&&<div className="mt-4">{alert}</div>}
    <div className="mt-5 flex gap-2">
     {page>0&&<button type="button" onClick={()=>{setPage(page-1);window.scrollTo(0,0);}} className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700">{text('Back','ย้อนกลับ')}</button>}
     {page<pages-1?<button type="button" disabled={!pageDone} onClick={()=>{setPage(page+1);window.scrollTo(0,0);}} className="flex-1 rounded-2xl bg-orange-500 py-3 text-sm font-extrabold text-white disabled:opacity-50">{text('Next','ถัดไป')}</button>
     :<button type="button" disabled={!!busy||done<items.length} onClick={()=>void submit()} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3 text-sm font-extrabold text-white disabled:opacity-50">{busy==='bigfive'&&<Loader2 className="h-4 w-4 animate-spin"/>}{text('Finish','ส่งคำตอบ')}</button>}
    </div>
   </div>}

   {state?.access&&state.consent&&!testing&&<>
    <div className={card}>
     <h2 className="font-bold text-slate-900">{text('Personality (Big Five)','บุคลิกภาพ (Big Five)')}</h2>
     {state.bigfive&&(()=>{const t=typeOf(state.bigfive.scores);return <div className="mt-3 flex items-center gap-3 rounded-2xl bg-orange-50 p-3">
      <span className="rounded-xl bg-orange-500 px-2.5 py-1.5 font-mono text-lg font-black tracking-wider text-white">{t.code}-{t.id}</span>
      <span><span className="block text-sm font-bold text-slate-900">{text(t.en,t.th)}</span><span className="block text-[11px] text-slate-500">{text('Your type, from your answers','ประเภทของคุณ จากคำตอบ')}</span></span>
     </div>;})()}
     {state.bigfive?<ul className="mt-3 space-y-3">{DOMAINS.map(d=>{const v=state.bigfive!.scores[d.key];return <li key={d.key}>
      <div className="flex justify-between text-sm"><span className="font-semibold text-slate-700">{text(d.en,d.th)}</span><span className="font-bold text-slate-900">{v.toFixed(1)}</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{width:`${((v-1)/4)*100}%`}}/></div>
     </li>;})}</ul>
     :<><p className="mt-1 text-sm text-slate-500">{text('60 questions · about 10 min','60 ข้อ · ประมาณ 10 นาที')}</p>
      <button type="button" onClick={()=>{setPage(Math.min(Math.floor(done/PAGE),pages-1));setTesting(true);window.scrollTo(0,0);}} className="mt-3 w-full rounded-2xl bg-orange-500 py-3.5 font-extrabold text-white">{done?text('Continue','ทำต่อ'):text('Start','เริ่ม')}</button></>}
    </div>

    <div className={card}>
     <h2 className="font-bold text-slate-900">{text('Top 5 strengths (VIA)','จุดแข็ง 5 อันดับแรก (VIA)')}</h2>
     <a href="https://www.viacharacter.org/" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-orange-600">{text('Take the free VIA test','ทำแบบทดสอบ VIA ฟรี')}<ExternalLink className="h-3.5 w-3.5"/></a>
     <p className="mt-1 text-[11px] text-slate-500">{text('Then tap your top 5 in order.','แล้วแตะ 5 อันดับแรกตามลำดับ')}</p>
     {chosen.length>0&&<ol className="mt-3 space-y-1">{chosen.map((k,i)=><li key={k} className="flex items-center gap-2 text-sm font-semibold text-slate-800"><span className="grid h-6 w-6 place-items-center rounded-full bg-orange-500 text-xs font-bold text-white">{i+1}</span>{name(k)}</li>)}</ol>}
     <div className="mt-3 flex flex-wrap gap-1.5">{strengths.map(s=>{const i=chosen.indexOf(s.key);return <button key={s.key} type="button" aria-pressed={i>=0} disabled={i<0&&chosen.length>=5} onClick={()=>toggle(s.key)} className={`rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-40 ${i>=0?'bg-orange-500 text-white':'bg-slate-100 text-slate-700'}`}>{text(s.en,s.th)}</button>;})}</div>
     {picks&&<button type="button" disabled={!!busy||chosen.length!==5} onClick={()=>void via()} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3 font-extrabold text-white disabled:opacity-50">{busy==='via'&&<Loader2 className="h-4 w-4 animate-spin"/>}{text('Save','บันทึก')}</button>}
    </div>

    <button type="button" disabled={!!busy} onClick={()=>void withdraw()} className="mx-auto flex items-center gap-1.5 text-xs font-bold text-rose-600 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/>{text('Delete my results','ลบผลของฉัน')}</button>
   </>}
  </section>
 </main>;
}
