import {useCallback,useEffect,useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,CheckCircle2,ChevronRight,ClipboardList,Grid2x2,HandHeart,Loader2,Megaphone,MessageCircleHeart,Search,Send,ShieldCheck,Users,X} from 'lucide-react';
import {useLanguage} from '@/hooks/useLanguage';
import Matrix from '@/components/Matrix';
import SurveyForm from '@/components/SurveyForm';
import {answerSurvey,loadVoice,markRepliesSeen,quadrant,sendFeedback,thankColleague,type Colleague,type OpenSurvey,type VoiceState,type VoiceStatus} from '@/lib/voice';

const shell='rounded-3xl bg-white shadow-md shadow-slate-200/60',card=shell+' p-5';

export default function Voice(){
 const navigate=useNavigate();
 const {language}=useLanguage();const th=language==='th';
 const text=useCallback((en:string,thai:string)=>th?thai:en,[th]);
 const [state,setState]=useState<VoiceState|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[draft,setDraft]=useState(''),[sent,setSent]=useState(false),[open,setOpen]=useState<OpenSurvey|null>(null),[answers,setAnswers]=useState<Record<string,number>>({}),[fresh,setFresh]=useState<Set<number>>(new Set()),[result,setResult]=useState<OpenSurvey|null>(null),[who,setWho]=useState<Colleague|null>(null),[find,setFind]=useState(''),[thanks,setThanks]=useState(''),[thanked,setThanked]=useState(''),[more,setMore]=useState(false),[failed,setFailed]=useState('');
 useEffect(()=>{loadVoice().then(s=>{setState(s);const unseen=(s.feedback??[]).filter(f=>f.reply&&!f.seen).map(f=>f.id);if(unseen.length){setFresh(new Set(unseen));void markRepliesSeen().catch(()=>undefined);}}).catch(e=>setError((e as Error).message));},[]);
 const run=async(key:string,fn:()=>Promise<VoiceState>)=>{setBusy(key);setError('');setFailed('');try{const s=await fn();setState(s);return s;}catch(e){setError((e as Error).message);setFailed(key);return null;}finally{setBusy('');}};
 const errAt=(key:string)=>failed===key&&error?<p role="alert" className="mt-3 flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-sm font-medium text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span></p>:null;
 const send=async()=>{if(await run('send',()=>sendFeedback(draft.trim()))){setDraft('');setSent(true);setTimeout(()=>setSent(false),4000);}};
 const thank=async()=>{if(!who)return;const name=who.name;if(await run('thank',()=>thankColleague(who.id,thanks.trim()))){setThanks('');setWho(null);setFind('');setThanked(name);setTimeout(()=>setThanked(''),4000);}};
 const matches=useMemo(()=>{const q=find.trim().toLowerCase();return q?(state?.colleagues??[]).filter(c=>`${c.name} ${c.department??''}`.toLowerCase().includes(q)).slice(0,6):[];},[find,state]);
 const monthName=(m:string)=>new Date(m+'-01T00:00:00+07:00').toLocaleDateString(th?'th-TH':'en-GB',{month:'long',year:'numeric',timeZone:'Asia/Bangkok'});
 const start=(s:OpenSurvey)=>{setAnswers({});setResult(null);setOpen(s);};
 const submit=async()=>{if(!open)return;const pick=(axis:'x'|'y')=>[1,2,3].map(n=>answers[`${axis}${n}`]);const s=await run('answer',()=>answerSurvey(open.roundId,pick('x'),pick('y')));if(s){setResult(s.surveys?.find(v=>v.code===open.code)??null);}};
 const todo=useMemo(()=>(state?.surveys??[]).filter(s=>!s.mine).length,[state]);
 const status=(s:VoiceStatus)=>{const m:Record<VoiceStatus,[string,string,string]>={new:['Sent','ส่งแล้ว','bg-slate-100 text-slate-600'],received:['Received','รับเรื่องแล้ว','bg-sky-50 text-sky-700'],in_progress:['In progress','กำลังดำเนินการ','bg-amber-50 text-amber-700'],done:['Done','เสร็จแล้ว','bg-emerald-50 text-emerald-700'],not_doing:['Not doing','ไม่ดำเนินการ','bg-rose-50 text-rose-700']};const [en,thai,c]=m[s];return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${c}`}>{text(en,thai)}</span>;};
 const axis=(s:OpenSurvey,a:'x'|'y')=>a==='x'?text(s.xEn,s.xTh):text(s.yEn,s.yTh);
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
   {error&&!failed&&<p role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 shadow-md shadow-slate-200/60"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span></p>}
   {state&&!state.access&&<div className={card+' text-center'}>
    <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><MessageCircleHeart className="h-7 w-7"/></span>
    <p className="mt-3 text-lg font-bold text-slate-900">{text('Not open yet','ยังไม่เปิดใช้งาน')}</p>
    <p className="mt-1 text-sm text-slate-500">{text('HR will let you know when it starts.','HR จะแจ้งเมื่อเริ่มใช้งาน')}</p>
   </div>}
 {state?.access&&state.summary&&<div className={card}>
    <h2 className="flex items-center gap-2 font-bold text-slate-900"><Megaphone className="h-4 w-4 text-indigo-600"/>{text('From HR','จาก HR')} · {monthName(state.summary.month)}</h2>
    <p className={`mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700 ${more?'':'line-clamp-6'}`}>{state.summary.body}</p>
    {state.summary.body.length>320&&<button type="button" onClick={()=>setMore(!more)} className="mt-1 text-xs font-bold text-indigo-700">{more?text('Show less','ย่อ'):text('Read more','อ่านต่อ')}</button>}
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
    <div className="mt-3"><Matrix x={text('Coaching','การโค้ช')} y={text('Trust','ความไว้ใจ')} dots={[{key:'team',x:state.team.y,y:state.team.x,tone:'team'}]} size="h-44"/></div>
   </div>}
   {state?.access&&<div className={card}>
    <h2 className="font-bold text-slate-900">{text('Send feedback','ส่งความเห็น')}</h2>
    <textarea rows={4} maxLength={2000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={text('An idea, a problem, or how you feel…','ไอเดีย ปัญหา หรือความรู้สึก…')} className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-base focus:border-indigo-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-200"/>
    <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5 shrink-0 text-indigo-600"/>{text('Sent with your name. Only HR, admin and the CEO can see it.','ส่งพร้อมชื่อของคุณ เฉพาะ HR แอดมิน และ CEO เท่านั้นที่เห็น')}</p>
    <button type="button" disabled={!!busy||draft.trim().length<3} onClick={()=>void send()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-violet-500 to-indigo-600 py-3.5 font-extrabold text-white shadow-lg shadow-indigo-200 transition active:scale-[0.98] disabled:opacity-50">{busy==='send'?<Loader2 className="h-5 w-5 animate-spin"/>:<Send className="h-5 w-5"/>}{text('Send to HR','ส่งให้ HR')}</button>
    {errAt('send')}
    {sent&&<p role="status" className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-4 w-4"/>{text('Sent. Thank you!','ส่งแล้ว ขอบคุณ!')}</p>}
   </div>}
   {state?.access&&!!state.matrices?.length&&<div className={card}>
    <h2 className="flex items-center gap-2 font-bold text-slate-900"><Grid2x2 className="h-4 w-4 text-indigo-600"/>{text('Where you are now','ตอนนี้คุณอยู่ตรงไหน')}</h2>
    <div className="mt-3 space-y-5">{state.matrices.map(m=>{const now=m.path[m.path.length-1];const k=now?quadrant({x:now.h,y:now.v}):null;
     return <div key={m.code}>
      <p className="text-sm font-bold text-slate-800">{text(m.titleEn,m.titleTh)}</p>
      <div className="mt-2"><Matrix x={text(m.hEn,m.hTh)} y={text(m.vEn,m.vTh)} size="h-44" dots={now?[{key:'now',x:now.h,y:now.v,tone:'now'}]:[]} trail={m.path.map(p=>({x:p.h,y:p.v}))} goal={m.goal?{x:m.goal.h,y:m.goal.v}:null}/></div>
      {k&&<p className="mt-2 text-center text-xs font-bold text-slate-700">{text(`Box ${k} · ${m.boxes[k].en}`,`ช่อง ${k} · ${m.boxes[k].th}`)}</p>}
      {m.goal&&<p className="mt-1 text-center text-[11px] text-indigo-700">{text('Target','เป้าหมาย')}: {text(m.boxes[quadrant({x:m.goal.h,y:m.goal.v})].en,m.boxes[quadrant({x:m.goal.h,y:m.goal.v})].th)}{m.goal.note?` · ${m.goal.note}`:''}</p>}
     </div>;})}</div>
   </div>}
   {state?.access&&state.colleagues&&<div className={card}>
    <h2 className="flex items-center gap-2 font-bold text-slate-900"><HandHeart className="h-4 w-4 text-rose-500"/>{text('Thank a colleague','ขอบคุณเพื่อนร่วมงาน')}</h2>
    <p className="mt-0.5 text-[11px] text-slate-500">{text('Say thanks. They see your name.','ขอบคุณเพื่อน เขาจะเห็นชื่อคุณ')}</p>
    {who?<div className="mt-3 flex items-center gap-2 rounded-2xl bg-rose-50 px-3 py-2"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-rose-900">{who.name}</span>{who.department&&<span className="block text-[11px] text-rose-700/70">{who.department}</span>}</span><button type="button" aria-label={text('Change','เปลี่ยน')} onClick={()=>setWho(null)} className="rounded-full p-1 text-rose-700"><X className="h-4 w-4"/></button></div>
    :<div className="relative mt-3"><Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={find} onChange={e=>setFind(e.target.value)} placeholder={text('Search a name','ค้นหาชื่อ')} className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pr-3 pl-9 text-base focus:border-rose-300 focus:bg-white focus:outline-hidden"/>
     {matches.length>0&&<ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">{matches.map(c=><li key={c.id}><button type="button" onClick={()=>{setWho(c);setFind('');}} className="block w-full px-4 py-2.5 text-left"><span className="block text-sm font-bold text-slate-800">{c.name}</span>{c.department&&<span className="block text-[11px] text-slate-500">{c.department}</span>}</button></li>)}</ul>}
    </div>}
    <textarea rows={2} maxLength={300} value={thanks} onChange={e=>setThanks(e.target.value)} placeholder={text('What did they help with?','เขาช่วยอะไรคุณ')} className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3 text-base focus:border-rose-300 focus:bg-white focus:outline-hidden"/>
    <button type="button" disabled={!!busy||!who||thanks.trim().length<3} onClick={()=>void thank()} className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-rose-500 to-pink-500 py-3.5 font-extrabold text-white shadow-lg shadow-rose-200 transition active:scale-[0.98] disabled:opacity-50">{busy==='thank'?<Loader2 className="h-5 w-5 animate-spin"/>:<HandHeart className="h-5 w-5"/>}{text('Send thank-you','ส่งคำขอบคุณ')}</button>
    {errAt('thank')}
    {thanked&&<p role="status" className="mt-3 flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-4 w-4"/>{text(`Sent to ${thanked}`,`ส่งถึง ${thanked} แล้ว`)}</p>}
   </div>}
   {state?.access&&!!state.thanks?.received.length&&<div className={shell}>
    <div className="flex items-center justify-between px-5 pt-5 pb-2"><h2 className="flex items-center gap-2 font-bold text-slate-900"><HandHeart className="h-4 w-4 text-rose-500"/>{text('Thank-yous for you','คำขอบคุณถึงคุณ')}</h2>{state.thanks.monthReceived>0&&<span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-bold text-white">{text(`${state.thanks.monthReceived} this month`,`เดือนนี้ ${state.thanks.monthReceived}`)}</span>}</div>
    <ul className="divide-y divide-slate-100 pb-1">{state.thanks.received.map(k=><li key={k.id} className="px-5 py-3"><p className="text-sm text-slate-800">{k.note}</p><p className="mt-0.5 text-[11px] text-slate-400">{k.from} · {when(k.at)}</p></li>)}</ul>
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
   <div role="dialog" aria-modal="true" aria-label={text((open??result)!.titleEn,(open??result)!.titleTh)} onClick={e=>e.stopPropagation()} className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:max-w-md sm:rounded-3xl ${open&&!result?'':'p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]'}`}>
    {open&&!result?<><SurveyForm survey={open} th={th} answers={answers} onAnswer={(k,v)=>setAnswers(a=>({...a,[k]:v}))} onSubmit={()=>void submit()} onClose={()=>setOpen(null)} busy={busy==='answer'}/>{errAt('answer')&&<div className="px-5 pb-5">{errAt('answer')}</div>}</>:result&&<>
    <span className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-slate-200 sm:hidden"/>
    <div className="flex items-center justify-between"><p className="text-lg font-extrabold text-slate-900">{text((open??result)!.titleEn,(open??result)!.titleTh)}</p><button type="button" aria-label={text('Close','ปิด')} onClick={()=>{setOpen(null);setResult(null);}} className="rounded-full bg-slate-100 p-1.5 text-slate-500"><X className="h-4 w-4"/></button></div>
     {result.about==='self'&&result.mine?<>
      <p className="mt-1 text-sm text-slate-500">{text('Your answers. This is not a grade.','คำตอบของคุณ ไม่ใช่เกรด')}</p>
      <div className="mt-4"><Matrix x={axis(result,'x')} y={axis(result,'y')} dots={[{key:'me',x:result.mine.x,y:result.mine.y,tone:'now'}]}/></div>
      <p className="mt-3 text-center text-sm font-bold text-slate-700">{axis(result,'x')} {result.mine.x.toFixed(1)} · {axis(result,'y')} {result.mine.y.toFixed(1)}</p>
      <p className="mt-1 text-center text-[11px] text-slate-500">{text('HR will talk it through with you in your 1:1.','HR จะคุยผลนี้กับคุณในการคุย 1:1')}</p>
     </>:<p className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-5 w-5"/>{text('Thank you. Your lead only sees the team average.','ขอบคุณ หัวหน้าเห็นเฉพาะค่าเฉลี่ยของทีม')}</p>}
     {open&&<button type="button" onClick={()=>{setOpen(null);setResult(null);}} className="mt-4 w-full rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700">{text('Close','ปิด')}</button>}
     {!open&&result.about==='self'&&<button type="button" onClick={()=>start(result)} className="mt-4 w-full rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700">{text('Answer again','ตอบใหม่')}</button>}
    </>}
   </div>
  </div>}
 </main>;
}
