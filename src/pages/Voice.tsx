import {useCallback,useEffect,useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,CheckCircle2,ChevronRight,ClipboardList,Loader2,MessageCircleHeart,Send,ShieldCheck,Users,X} from 'lucide-react';
import {useLanguage} from '@/hooks/useLanguage';
import Matrix from '@/components/Matrix';
import {answerSurvey,loadVoice,markRepliesSeen,quadrant,sendFeedback,type OpenSurvey,type VoiceState,type VoiceStatus} from '@/lib/voice';

const shell='rounded-3xl bg-white shadow-md shadow-slate-200/60',card=shell+' p-5';
const scale=[1,2,3,4,5];

export default function Voice(){
 const navigate=useNavigate();
 const {language}=useLanguage();const th=language==='th';
 const text=useCallback((en:string,thai:string)=>th?thai:en,[th]);
 const [state,setState]=useState<VoiceState|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[draft,setDraft]=useState(''),[sent,setSent]=useState(false),[open,setOpen]=useState<OpenSurvey|null>(null),[answers,setAnswers]=useState<Record<string,number>>({}),[fresh,setFresh]=useState<Set<number>>(new Set()),[result,setResult]=useState<OpenSurvey|null>(null);
 useEffect(()=>{loadVoice().then(s=>{setState(s);const unseen=(s.feedback??[]).filter(f=>f.reply&&!f.seen).map(f=>f.id);if(unseen.length){setFresh(new Set(unseen));void markRepliesSeen().catch(()=>undefined);}}).catch(e=>setError((e as Error).message));},[]);
 const run=async(key:string,fn:()=>Promise<VoiceState>)=>{setBusy(key);setError('');try{const s=await fn();setState(s);return s;}catch(e){setError((e as Error).message);return null;}finally{setBusy('');}};
 const send=async()=>{if(await run('send',()=>sendFeedback(draft.trim()))){setDraft('');setSent(true);setTimeout(()=>setSent(false),4000);}};
 const start=(s:OpenSurvey)=>{setAnswers({});setResult(null);setOpen(s);};
 const submit=async()=>{if(!open)return;const pick=(axis:'x'|'y')=>[1,2,3].map(n=>answers[`${axis}${n}`]);const s=await run('answer',()=>answerSurvey(open.roundId,pick('x'),pick('y')));if(s){setResult(s.surveys?.find(v=>v.code===open.code)??null);}};
 const todo=useMemo(()=>(state?.surveys??[]).filter(s=>!s.mine).length,[state]);
 const status=(s:VoiceStatus)=>{const m:Record<VoiceStatus,[string,string,string]>={new:['Sent','ส่งแล้ว','bg-slate-100 text-slate-600'],received:['Received','รับเรื่องแล้ว','bg-sky-50 text-sky-700'],in_progress:['In progress','กำลังดำเนินการ','bg-amber-50 text-amber-700'],done:['Done','เสร็จแล้ว','bg-emerald-50 text-emerald-700'],not_doing:['Not doing','ไม่ดำเนินการ','bg-rose-50 text-rose-700']};const [en,thai,c]=m[s];return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${c}`}>{text(en,thai)}</span>;};
 const axis=(s:OpenSurvey,a:'x'|'y')=>a==='x'?text(s.xEn,s.xTh):text(s.yEn,s.yTh);
 const complete=open?open.questions.every(q=>answers[`${q.axis}${q.n}`]):false;
 const when=(iso:string)=>new Date(iso).toLocaleDateString(th?'th-TH':'en-GB',{day:'numeric',month:'short',timeZone:'Asia/Bangkok'});
 return <main className="min-h-dvh bg-slate-100 pb-10">
  <header className="relative overflow-hidden bg-linear-to-br/srgb from-violet-500 via-indigo-600 to-sky-700 px-5 pt-5 pb-20 text-white">
   <span className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-white/10"/>
   <div className="relative md:mx-auto md:max-w-2xl">
    <button type="button" onClick={()=>navigate('/')} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pr-3.5 pl-2.5 text-sm font-semibold backdrop-blur-sm"><ArrowLeft className="h-4 w-4"/>{text('Back','กลับ')}</button>
    <h1 className="mt-5 flex items-center gap-2 text-3xl font-extrabold"><MessageCircleHeart className="h-7 w-7"/>{text('Your voice','เสียงของคุณ')}</h1>
    <p className="mt-1 text-sm text-indigo-50">{text('HR replies to every message.','HR ตอบกลับทุกเรื่อง')}</p>
   </div>
  </header>
  <section className="relative -mt-12 space-y-4 px-4 md:mx-auto md:max-w-2xl">
   {state===null&&!error&&<div className={card+' flex items-center gap-3 text-slate-500'}><Loader2 className="h-5 w-5 animate-spin text-indigo-600"/>{text('Loading…','กำลังโหลด…')}</div>}
   {error&&<p role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 shadow-md shadow-slate-200/60"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span></p>}
   {state&&!state.access&&<div className={card+' text-center'}>
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><MessageCircleHeart className="h-7 w-7"/></span>
    <p className="mt-3 text-lg font-bold text-slate-900">{text('Not open yet','ยังไม่เปิดใช้งาน')}</p>
    <p className="mt-1 text-sm text-slate-500">{text('HR will let you know when it starts.','HR จะแจ้งเมื่อเริ่มใช้งาน')}</p>
   </div>}
   {state?.access&&!!state.surveys?.length&&<div className={shell}>
    <div className="flex items-center justify-between px-5 pt-5 pb-2"><h2 className="flex items-center gap-2 font-bold text-slate-900"><ClipboardList className="h-4 w-4 text-indigo-600"/>{text('Surveys','แบบสอบถาม')}</h2>{todo>0&&<span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">{text(`${todo} to do`,`เหลือ ${todo}`)}</span>}</div>
    <ul className="divide-y divide-slate-100 pb-1">{state.surveys.map(s=><li key={s.code}><button type="button" onClick={()=>s.mine&&s.about==='self'?setResult(s):start(s)} className="flex w-full items-center gap-3 px-5 py-3 text-left">
     <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${s.mine?'bg-emerald-50 text-emerald-700':'bg-indigo-50 text-indigo-700'}`}>{s.mine?<CheckCircle2 className="h-5 w-5"/>:s.code}</span>
     <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{text(s.titleEn,s.titleTh)}</span><span className="block truncate text-[11px] text-slate-500">{s.about==='lead'&&s.lead?text(`About ${s.lead}`,`เกี่ยวกับ ${s.lead}`):text('6 questions · 2 min','6 ข้อ · 2 นาที')}</span></span>
     {s.mine?<span className="text-[11px] font-bold text-emerald-700">{text('Done','ตอบแล้ว')}</span>:<span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">{text('Start','เริ่ม')}</span>}
     <ChevronRight className="h-4 w-4 shrink-0 text-slate-300"/>
    </button></li>)}</ul>
   </div>}
   {state?.access&&state.team&&<div className={card}>
    <h2 className="flex items-center gap-2 font-bold text-slate-900"><Users className="h-4 w-4 text-sky-600"/>{text('How your team sees you','ทีมมองคุณอย่างไร')}</h2>
    <p className="mt-0.5 text-[11px] text-slate-500">{text(`Average of ${state.team.count} answers`,`ค่าเฉลี่ยจาก ${state.team.count} คน`)}</p>
    <div className="mt-3"><Matrix x={text('Trust','ความไว้ใจ')} y={text('Coaching','การโค้ช')} dots={[{key:'team',x:state.team.x,y:state.team.y,tone:'team'}]} size="h-44"/></div>
   </div>}
   {state?.access&&<div className={card}>
    <h2 className="font-bold text-slate-900">{text('Send feedback','ส่งความเห็น')}</h2>
    <textarea rows={4} maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={text('An idea, a problem, or how you feel…','ไอเดีย ปัญหา หรือความรู้สึก…')} className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-base focus:border-indigo-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-200"/>
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600"/>{text('Sent with your name. Only HR sees it.','ส่งพร้อมชื่อของคุณ เห็นเฉพาะ HR')}</p>
    <button type="button" disabled={!!busy||draft.trim().length<3} onClick={()=>void send()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-violet-500 to-indigo-600 py-3.5 font-extrabold text-white shadow-lg shadow-indigo-200 transition active:scale-[0.98] disabled:opacity-50">{busy==='send'?<Loader2 className="h-5 w-5 animate-spin"/>:<Send className="h-5 w-5"/>}{text('Send to HR','ส่งให้ HR')}</button>
    {sent&&<p role="status" className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-4 w-4"/>{text('Sent. Thank you!','ส่งแล้ว ขอบคุณ!')}</p>}
   </div>}
   {state?.access&&!!state.feedback?.length&&<div className={shell}>
    <h2 className="px-5 pt-5 pb-2 font-bold text-slate-900">{text('My feedback','ความเห็นของฉัน')}</h2>
    <ul className="divide-y divide-slate-100 pb-1">{state.feedback.map(f=><li key={f.id} className="px-5 py-3">
     <div className="flex items-start justify-between gap-2"><p className="min-w-0 text-sm whitespace-pre-line text-slate-800">{f.body}</p>{status(f.status)}</div>
     <p className="mt-1 text-[11px] text-slate-400">{when(f.createdAt)}</p>
     {f.reply&&<div className={`mt-2 rounded-2xl p-3 text-sm ${fresh.has(f.id)?'bg-indigo-50 ring-2 ring-indigo-200':'bg-slate-50'}`}><p className="text-[11px] font-bold text-indigo-700">{text('HR reply','HR ตอบกลับ')}{fresh.has(f.id)&&<span className="ml-1.5 rounded-full bg-indigo-600 px-1.5 py-px text-[10px] text-white">{text('New','ใหม่')}</span>}</p><p className="mt-0.5 whitespace-pre-line text-slate-700">{f.reply}</p></div>}
    </li>)}</ul>
   </div>}
  </section>
  {(open||result)&&<div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center" onClick={()=>{setOpen(null);setResult(null);}}>
   <div role="dialog" aria-modal="true" aria-label={text((open??result)!.titleEn,(open??result)!.titleTh)} onClick={e=>e.stopPropagation()} className="max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-3xl">
    <span className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-slate-200 sm:hidden"/>
    <div className="flex items-center justify-between"><p className="text-lg font-extrabold text-slate-900">{text((open??result)!.titleEn,(open??result)!.titleTh)}</p><button type="button" aria-label={text('Close','ปิด')} onClick={()=>{setOpen(null);setResult(null);}} className="rounded-full bg-slate-100 p-1.5 text-slate-500"><X className="h-4 w-4"/></button></div>
    {result?<>
     {result.about==='self'&&result.mine?<>
      <p className="mt-1 text-sm text-slate-500">{text('Your answers. This is not a grade.','คำตอบของคุณ ไม่ใช่เกรด')}</p>
      <div className="mt-4"><Matrix x={axis(result,'x')} y={axis(result,'y')} dots={[{key:'me',x:result.mine.x,y:result.mine.y,tone:'now'}]}/></div>
      <p className="mt-3 text-center text-sm font-bold text-slate-700">{text(`Box ${quadrant(result.mine)}`,`ช่อง ${quadrant(result.mine)}`)} · {axis(result,'x')} {result.mine.x.toFixed(1)} · {axis(result,'y')} {result.mine.y.toFixed(1)}</p>
      <p className="mt-1 text-center text-[11px] text-slate-500">{text('HR will talk it through with you in your 1:1.','HR จะคุยผลนี้กับคุณในการคุย 1:1')}</p>
     </>:<p className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-5 w-5"/>{text('Thank you. Your lead only sees the team average.','ขอบคุณ หัวหน้าเห็นเฉพาะค่าเฉลี่ยของทีม')}</p>}
     {open&&<button type="button" onClick={()=>setOpen(null)} className="mt-4 w-full rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700">{text('Close','ปิด')}</button>}
     {!open&&result.about==='self'&&<button type="button" onClick={()=>start(result)} className="mt-4 w-full rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700">{text('Answer again','ตอบใหม่')}</button>}
    </>:open&&<>
     <p className="mt-1 text-xs text-slate-500">{text('1 = disagree · 5 = agree','1 = ไม่เห็นด้วย · 5 = เห็นด้วย')}</p>
     <ol className="mt-4 space-y-4">{open.questions.map((q,i)=>{const k=`${q.axis}${q.n}`;return <li key={k}>
      <p className="text-sm font-semibold text-slate-800">{i+1}. {text(q.en,q.th)}</p>
      <div className="mt-2 grid grid-cols-5 gap-1.5">{scale.map(v=><button key={v} type="button" aria-pressed={answers[k]===v} onClick={()=>setAnswers(a=>({...a,[k]:v}))} className={`rounded-xl py-2.5 text-sm font-extrabold transition ${answers[k]===v?'bg-indigo-600 text-white shadow-md shadow-indigo-200':'bg-slate-100 text-slate-600'}`}>{v}</button>)}</div>
     </li>;})}</ol>
     <button type="button" disabled={!!busy||!complete} onClick={()=>void submit()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-violet-500 to-indigo-600 py-3.5 font-extrabold text-white shadow-lg shadow-indigo-200 disabled:opacity-50">{busy==='answer'?<Loader2 className="h-5 w-5 animate-spin"/>:<CheckCircle2 className="h-5 w-5"/>}{text('Submit','ส่งคำตอบ')}</button>
    </>}
   </div>
  </div>}
 </main>;
}
