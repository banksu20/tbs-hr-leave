import {useCallback,useEffect,useMemo,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,CheckCircle2,ExternalLink,Loader2,Lock,Pencil,ShieldCheck,Sparkles,Trash2} from 'lucide-react';
import {useLanguage} from '@/hooks/useLanguage';
import {DOMAINS,LETTERS,SCALE,TYPES,giveConsent,loadAssess,openVia,saveVia,sendBigFive,sendOejts,withdrawConsent,type AssessState} from '@/lib/assess';

const shell='rounded-3xl bg-white shadow-md shadow-slate-200/60',card=shell+' p-5';
const DRAFT='tbs-bigfive-draft',ODRAFT='tbs-oejts-draft';
type Test=''|'bigfive'|'oejts';
const readDraft=(k:string):Record<string,number>=>{try{return JSON.parse(localStorage.getItem(k)||'{}');}catch{return {};}};

export default function Assessments(){
 const navigate=useNavigate();
 const {language}=useLanguage();const th=language==='th';
 const text=useCallback((en:string,thai:string)=>th?thai:en,[th]);
 const [state,setState]=useState<AssessState|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[testing,setTesting]=useState<Test>(''),[page,setPage]=useState(0),[sure,setSure]=useState(false);
 const [answers,setAnswers]=useState<Record<string,number>>(()=>readDraft(DRAFT)),[oAnswers,setOAnswers]=useState<Record<string,number>>(()=>readDraft(ODRAFT)),[picks,setPicks]=useState<string[]|null>(null);
 useEffect(()=>{loadAssess().then(setState).catch(e=>setError((e as Error).message));},[]);
 useEffect(()=>{localStorage.setItem(DRAFT,JSON.stringify(answers));},[answers]);
 useEffect(()=>{localStorage.setItem(ODRAFT,JSON.stringify(oAnswers));},[oAnswers]);
 const run=async(key:string,fn:()=>Promise<AssessState>)=>{setBusy(key);setError('');try{const s=await fn();setState(s);return s;}catch(e){setError((e as Error).message);return null;}finally{setBusy('');}};
 const big=testing==='bigfive',per=big?10:8;
 const bigItems=useMemo(()=>state?.items??[],[state]),oItems=useMemo(()=>state?.oejtsItems??[],[state]);
 const ns=(big?bigItems:oItems).map(i=>i.n),got=big?answers:oAnswers;
 const pageNs=ns.slice(page*per,(page+1)*per);
 const pages=Math.max(1,Math.ceil(ns.length/per));
 const done=ns.filter(n=>got[n]).length;
 const pageDone=pageNs.every(n=>got[n]);
 const strengths=useMemo(()=>[...(state?.strengths??[])].sort((a,b)=>(th?a.th:a.en).localeCompare(th?b.th:b.en,th?'th':'en')),[state,th]);
 const name=(k:string)=>{const s=strengths.find(x=>x.key===k);return s?text(s.en,s.th):k;};
 const chosen=picks??state?.via?.top5??[];
 const slots=[0,1,2,3,4].map(i=>chosen[i]??''),filled=slots.filter(Boolean).length;
 const pick=(i:number,k:string)=>{const cur=[...slots];cur[i]=k;setPicks(cur);};
 const via=async()=>{if(await run('via',()=>saveVia(slots)))setPicks(null);};
 const open=(t:Test)=>{const b=t==='bigfive',list=(b?bigItems:oItems).map(i=>i.n),n=b?10:8,d=b?answers:oAnswers;setPage(Math.min(Math.floor(list.filter(x=>d[x]).length/n),Math.max(0,Math.ceil(list.length/n)-1)));setSure(false);setTesting(t);window.scrollTo(0,0);};
 const close=()=>{setTesting('');setSure(false);window.scrollTo(0,0);};
 const submit=async()=>{
  if(big){if(await run('bigfive',()=>sendBigFive(answers))){localStorage.removeItem(DRAFT);setAnswers({});close();}}
  else if(await run('oejts',()=>sendOejts(oAnswers))){localStorage.removeItem(ODRAFT);setOAnswers({});close();}
 };
 const withdraw=async()=>{if(!confirm(text('Delete all your results? You can\'t redo the tests unless HR reopens them.','ลบผลทั้งหมด? จะทำแบบทดสอบใหม่ไม่ได้ จนกว่า HR จะเปิดให้')))return;if(await run('withdraw',withdrawConsent)){localStorage.removeItem(DRAFT);localStorage.removeItem(ODRAFT);setAnswers({});setOAnswers({});setPicks(null);close();}};
 const alert=error&&<p role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span></p>;
 const lockedNote=<p className="mt-2 flex items-center gap-2 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600"><Lock className="h-4 w-4 shrink-0"/>{text('Done before. Ask HR to reopen it.','เคยทำแล้ว ขอให้ HR เปิดให้ใหม่')}</p>;
 const once=<p className="mt-1 text-[11px] font-semibold text-orange-700">{text('One go only. Answer as you really are.','ทำได้ครั้งเดียว ตอบตามที่เป็นจริง')}</p>;
 const startBtn=(t:Test,n:number)=><button type="button" onClick={()=>open(t)} className="mt-3 w-full rounded-2xl bg-orange-500 py-3.5 font-extrabold text-white">{n?text('Continue','ทำต่อ'):text('Start','เริ่ม')}</button>;
 const credit='mt-3 text-[11px] text-slate-400';
 const oejts=state?.oejts,ot=oejts?TYPES[oejts.type]:undefined;

 return <main className="min-h-dvh bg-slate-100 pb-10">
  <header className="relative overflow-hidden bg-linear-to-br/srgb from-amber-400 via-orange-500 to-rose-500 px-5 pt-5 pb-20 text-white">
   <div className="relative md:mx-auto md:max-w-2xl">
    <button type="button" onClick={()=>testing?close():navigate('/')} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pr-3.5 pl-2.5 text-sm font-semibold backdrop-blur-sm"><ArrowLeft className="h-4 w-4"/>{text('Back','กลับ')}</button>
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
     <li>• {text('Two short tests and your top 5 VIA strengths.','แบบทดสอบสั้น 2 ชุด และจุดแข็ง VIA 5 อันดับแรก')}</li>
     <li>• {text('Each test is one go only.','แต่ละแบบทดสอบทำได้ครั้งเดียว')}</li>
     <li>• {text('Used to plan your growth and work. Never for pay or grades.','ใช้วางแผนการเติบโตและงานของคุณ ไม่ใช้ตัดสินเงินเดือนหรือเกรด')}</li>
     <li>• {text('Only you, HR and admin see it.','เห็นเฉพาะคุณ HR และแอดมิน')}</li>
     <li>• {text('Deleted when you leave, or any time you ask.','ลบเมื่อคุณลาออก หรือเมื่อคุณขอ')}</li>
    </ul>
    <button type="button" disabled={!!busy} onClick={()=>void run('consent',giveConsent)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-orange-500 to-rose-500 py-3.5 font-extrabold text-white shadow-lg shadow-orange-200 disabled:opacity-50">{busy==='consent'?<Loader2 className="h-5 w-5 animate-spin"/>:<CheckCircle2 className="h-5 w-5"/>}{text('I agree','ยินยอม')}</button>
   </div>}

   {state?.access&&state.consent&&testing&&ns.length>0&&<div className={card}>
    <div className="flex items-center justify-between"><h2 className="font-bold text-slate-900">{big?text('How much is this like you?','ข้อความนี้ตรงกับคุณแค่ไหน'):text('Which side is more like you?','คุณใกล้ฝั่งไหนมากกว่า')}</h2><span className="text-xs font-bold text-slate-500">{done}/{ns.length}</span></div>
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{width:`${(done/ns.length)*100}%`}}/></div>
    {big?<>
     {!th&&bigItems.slice(page*per,(page+1)*per).some(i=>!i.en)&&<p className="mt-2 text-[11px] text-slate-500">Some questions are in Thai.</p>}
     <ol className="mt-4 space-y-4">{bigItems.slice(page*per,(page+1)*per).map(i=><li key={i.n}>
      <p className="text-[15px] font-semibold text-slate-800">{i.en?text(`I ${i.en.charAt(0).toLowerCase()}${i.en.slice(1)}`,i.th):i.th}</p>
      <div className="mt-2 grid grid-cols-5 gap-1.5">{SCALE.map(s=><button key={s.v} type="button" aria-pressed={answers[i.n]===s.v} onClick={()=>setAnswers(a=>({...a,[i.n]:s.v}))} className={`rounded-xl px-1 py-2 text-center ${answers[i.n]===s.v?'bg-orange-500 text-white':'bg-slate-100 text-slate-600'}`}><span className="block text-sm font-bold">{s.v}</span><span className="block text-[10px] leading-tight">{text(s.en,s.th)}</span></button>)}</div>
     </li>)}</ol>
    </>:<><p className="mt-3 text-[11px] text-slate-500">{text('Bigger circle = more like that side. Middle = both.','วงใหญ่ = ใกล้ฝั่งนั้นมาก · วงกลาง = พอ ๆ กัน')}</p>
     <ol className="mt-3 space-y-3">{oItems.slice(page*per,(page+1)*per).map(i=>{const l=text(i.leftEn,i.leftTh),r=text(i.rightEn,i.rightTh),a=oAnswers[i.n];return <li key={i.n} className={`rounded-2xl p-3.5 ${a?'bg-slate-50':'bg-white ring-1 ring-slate-200'}`}>
      <div className="flex justify-between gap-4 text-[14px] leading-snug"><span className={`flex-1 ${a&&a<3?'font-bold text-sky-700':'font-semibold text-slate-700'}`}>{l}</span><span className={`flex-1 text-right ${a&&a>3?'font-bold text-orange-700':'font-semibold text-slate-700'}`}>{r}</span></div>
      <div className="mt-3 flex items-center justify-between px-1" role="radiogroup" aria-label={`${l} / ${r}`}>{[1,2,3,4,5].map(v=>{const on=a===v,side=v<3?'sky':v>3?'orange':'slate',size=v===3?'h-6 w-6':v===2||v===4?'h-8 w-8':'h-10 w-10';
       const ring={sky:'border-sky-400',orange:'border-orange-400',slate:'border-slate-300'}[side],fill={sky:'bg-sky-500 border-sky-500',orange:'bg-orange-500 border-orange-500',slate:'bg-slate-500 border-slate-500'}[side];
       return <button key={v} type="button" role="radio" aria-checked={on} aria-label={String(v)} onClick={()=>setOAnswers(x=>({...x,[i.n]:v}))} className="grid h-11 w-11 place-items-center"><span className={`grid place-items-center rounded-full border-2 transition ${size} ${on?fill:ring+' bg-white'}`}>{on&&<CheckCircle2 className="h-4 w-4 text-white"/>}</span></button>;})}</div>
     </li>;})}</ol></>}
    {alert&&<div className="mt-4">{alert}</div>}
    {page===pages-1&&done===ns.length&&<label className="mt-5 flex items-start gap-2 rounded-2xl bg-orange-50 p-3 text-sm text-slate-700"><input type="checkbox" checked={sure} onChange={e=>setSure(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-orange-500"/>{text('I\'m done. I can\'t change my answers after this.','ตอบครบแล้ว ส่งแล้วแก้ไขไม่ได้')}</label>}
    <div className="mt-5 flex gap-2">
     {page>0&&<button type="button" onClick={()=>{setPage(page-1);window.scrollTo(0,0);}} className="flex-1 rounded-2xl bg-slate-100 py-3 text-sm font-bold text-slate-700">{text('Back','ย้อนกลับ')}</button>}
     {page<pages-1?<button type="button" disabled={!pageDone} onClick={()=>{setPage(page+1);window.scrollTo(0,0);}} className="flex-1 rounded-2xl bg-orange-500 py-3 text-sm font-extrabold text-white disabled:opacity-50">{text('Next','ถัดไป')}</button>
     :<button type="button" disabled={!!busy||done<ns.length||!sure} onClick={()=>void submit()} className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3 text-sm font-extrabold text-white disabled:opacity-50">{!!busy&&<Loader2 className="h-4 w-4 animate-spin"/>}{text('Send','ส่งคำตอบ')}</button>}
    </div>
   </div>}

   {state?.access&&state.consent&&!testing&&<>
    <div className={card}>
     <h2 className="font-bold text-slate-900">{text('Personality type (16 types)','ประเภทบุคลิกภาพ (16 แบบ)')}</h2>
     {oejts?<>
      <div className="mt-3 flex items-center gap-3 rounded-2xl bg-orange-50 p-3">
       <span className="rounded-xl bg-orange-500 px-2.5 py-1.5 font-mono text-lg font-black tracking-wider text-white">{oejts.type}</span>
       {ot&&<span className="text-sm font-bold text-slate-900">{text(ot.en,ot.th)}</span>}
      </div>
      <ul className="mt-3 space-y-3">{LETTERS.map(l=>{const v=Number(oejts.scores[l.key]),hi=v>24,w=Math.max(2,Math.min(50,Math.abs(v-24)/16*50));return <li key={l.key}>
       <div className="flex justify-between text-xs font-semibold"><span className={hi?'text-slate-400':'text-slate-900'}>{l.lo} · {text(l.en[0],l.th[0])}</span><span className={hi?'text-slate-900':'text-slate-400'}>{text(l.en[1],l.th[1])} · {l.hi}</span></div>
       <div className="relative mt-1 h-2 rounded-full bg-slate-100"><div className="absolute top-0 left-1/2 h-2 w-px bg-slate-300"/><div className={`absolute top-0 h-2 rounded-full bg-orange-500 ${hi?'left-1/2':'right-1/2'}`} style={{width:`${w}%`}}/></div>
      </li>;})}</ul>
     </>:state.oejtsLocked?lockedNote:<><p className="mt-1 text-sm text-slate-500">{text('32 questions · about 5 min','32 ข้อ · ประมาณ 5 นาที')}</p>{once}{startBtn('oejts',Object.keys(oAnswers).length)}</>}
     <p className={credit}>OEJTS 1.2 · Open Psychometrics · CC BY-NC-SA 4.0</p>
    </div>

    <div className={card}>
     <h2 className="font-bold text-slate-900">{text('Personality (Big Five)','บุคลิกภาพ (Big Five)')}</h2>
     {state.bigfive?<ul className="mt-3 space-y-3">{DOMAINS.map(d=>{const v=state.bigfive!.scores[d.key];return <li key={d.key}>
      <div className="flex justify-between text-sm"><span className="font-semibold text-slate-700">{text(d.en,d.th)}</span><span className="font-bold text-slate-900">{v<2.5?text('Low','ต่ำ'):v<=3.5?text('Middle','กลาง'):text('High','สูง')}</span></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{width:`${((v-1)/4)*100}%`}}/></div>
     </li>;})}</ul>
     :state.locked?lockedNote:<><p className="mt-1 text-sm text-slate-500">{text('60 questions · about 10 min','60 ข้อ · ประมาณ 10 นาที')}</p>{once}{startBtn('bigfive',Object.keys(answers).length)}</>}
     <p className={credit}>IPIP-Thai · Jatupornphan &amp; Nimnuan, Chula Med J 2013 · CC BY-NC-ND 4.0{th?'':' · English: IPIP, public domain'}</p>
    </div>

    <div className={card}>
     <h2 className="font-bold text-slate-900">{text('Top 5 strengths (VIA)','จุดแข็ง 5 อันดับแรก (VIA)')}</h2>
     {state.via&&!picks?<>
      <ol className="mt-3 space-y-1.5">{state.via.top5.map((k,i)=><li key={k} className="flex items-center gap-2 text-sm font-semibold text-slate-800"><span className="grid h-6 w-6 place-items-center rounded-full bg-orange-500 text-xs font-bold text-white">{i+1}</span>{name(k)}</li>)}</ol>
      <button type="button" onClick={()=>setPicks(state.via!.top5)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-slate-500"><Pencil className="h-3.5 w-3.5"/>{text('Change','แก้ไข')}</button>
     </>:<ol className="mt-3 space-y-4">
      <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-orange-100 text-xs font-black text-orange-700">1</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{text('Do the free test on the VIA site','ทำแบบทดสอบฟรีบนเว็บ VIA')}</p><p className="text-[11px] text-slate-500">{text('About 15 min. Sign up free, then see your list.','ประมาณ 15 นาที สมัครฟรี แล้วดูผลลำดับของคุณ')}</p>
       <button type="button" onClick={openVia} className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-orange-50 px-3 py-2 text-sm font-bold text-orange-700">{text('Open VIA','เปิดเว็บ VIA')}<ExternalLink className="h-3.5 w-3.5"/></button></div></li>
      <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-orange-100 text-xs font-black text-orange-700">2</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{text('Come back and choose your top 5','กลับมาเลือก 5 อันดับแรก')}</p>
       <div className="mt-2 space-y-1.5">{slots.map((k,i)=><label key={i} className="flex items-center gap-2"><span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${k?'bg-orange-500 text-white':'bg-slate-100 text-slate-500'}`}>{i+1}</span>
        <select value={k} onChange={e=>pick(i,e.target.value)} aria-label={text(`Strength number ${i+1}`,`จุดแข็งอันดับ ${i+1}`)} className={`min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-sm ${k?'border-orange-200 bg-orange-50 font-semibold text-slate-800':'border-slate-200 bg-white text-slate-400'}`}>
         <option value="">{text('Choose…','เลือก…')}</option>
         {strengths.filter(s=>s.key===k||!slots.includes(s.key)).map(s=><option key={s.key} value={s.key}>{th?`${s.th} · ${s.en}`:s.en}</option>)}
        </select></label>)}</div></div></li>
      <li className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-orange-100 text-xs font-black text-orange-700">3</span><div className="min-w-0 flex-1"><button type="button" disabled={!!busy||filled!==5} onClick={()=>void via()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3 font-extrabold text-white disabled:opacity-50">{busy==='via'&&<Loader2 className="h-4 w-4 animate-spin"/>}{filled===5?text('Save','บันทึก'):text(`Pick ${5-filled} more`,`เลือกอีก ${5-filled}`)}</button>
       {state.via&&<button type="button" onClick={()=>setPicks(null)} className="mt-2 w-full text-xs font-bold text-slate-500">{text('Cancel','ยกเลิก')}</button>}</div></li>
     </ol>}
    </div>

    <button type="button" disabled={!!busy} onClick={()=>void withdraw()} className="mx-auto flex items-center gap-1.5 text-xs font-bold text-rose-600 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/>{text('Delete my results','ลบผลของฉัน')}</button>
   </>}
  </section>
 </main>;
}
