import {useCallback,useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {AlertTriangle,ArrowLeft,Building2,Camera,CheckCircle2,Loader2,LogIn,LogOut,RefreshCw,ShieldCheck,Wifi,WifiOff} from 'lucide-react';
import {useLanguage} from '@/hooks/useLanguage';
import {clearPending,clock,hours,markPending,prepareSelfie,takePending} from '@/lib/attendance';
import {loadOffice,officeAction,OfficeError,OFFICE_PENDING,type OfficeState} from '@/lib/office';

const shell='rounded-3xl bg-white shadow-md shadow-slate-200/60',card=shell+' p-5';

export default function OfficeClock(){
 const navigate=useNavigate();
 const {language}=useLanguage();const th=language==='th';
 const text=useCallback((en:string,thai:string)=>th?thai:en,[th]);
 const [state,setState]=useState<OfficeState|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[done,setDone]=useState(''),[now,setNow]=useState(Date.now());
 const camera=useRef<HTMLInputElement>(null),[action,setAction]=useState<'in'|'out'>('in');
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t);},[]);
 const run=async(key:string,fn:()=>Promise<OfficeState>)=>{
  setBusy(key);setError('');
  try{setState(await fn());return true;}
  catch(e){const err=e as OfficeError;if(err.state)setState(err.state);setError(err.message);return false;}
  finally{setBusy('');}
 };
 const load=useCallback(()=>loadOffice().then(s=>{setState(s);return s;}).catch(e=>{setError((e as Error).message);return null;}),[]);
 useEffect(()=>{void load().then(s=>{
  const lost=takePending(15*60000,OFFICE_PENDING);
  if(!s||!lost||(lost==='in')===!!s.current)return;
  setError(lost==='in'?text('Your clock-in didn’t go through. Please take the photo again.','ลงเวลาเข้าไม่สำเร็จ กรุณาถ่ายรูปใหม่'):text('Your clock-out didn’t go through. Please take the photo again.','ลงเวลาออกไม่สำเร็จ กรุณาถ่ายรูปใหม่'));
 });},[load,text]);
 useEffect(()=>{const el=camera.current;if(!el)return;const cancel=()=>clearPending(OFFICE_PENDING);el.addEventListener('cancel',cancel);return()=>el.removeEventListener('cancel',cancel);});
 useEffect(()=>{if(!done)return;const t=setTimeout(()=>setDone(''),5000);return()=>clearTimeout(t);},[done]);
 const takePhoto=(a:'in'|'out')=>{setAction(a);setError('');setDone('');markPending(a,OFFICE_PENDING);camera.current?.click();};
 const punch=(file?:File)=>{
  if(!file){clearPending(OFFICE_PENDING);return;}
  void run(action,async()=>{
   try{const photo=await prepareSelfie(file);const s=await officeAction(action,{photo});setDone(action);return s;}
   finally{clearPending(OFFICE_PENDING);if(camera.current)camera.current.value='';}
  });
 };
 const current=state?.current;
 const live=current?Math.max(0,Math.floor((now-new Date(current.in).getTime())/60000)):0;
 const todayMin=(state?.shifts??[]).filter(s=>s.date===state?.today&&s.id!==current?.id).reduce((a,s)=>a+s.workedMin,0)+live;
 const nowDate=new Date(now);
 const history=(state?.shifts??[]).filter(s=>s.id!==current?.id);
 const ready=!!state?.open&&state.consented;
 return <main className="min-h-dvh bg-slate-50 pb-16">
  <header className="relative overflow-hidden rounded-b-[2rem] bg-linear-to-br/srgb from-indigo-500 via-blue-600 to-cyan-700 px-5 pt-6 pb-20 text-white">
   <span className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-white/10"/>
   <div className="relative md:mx-auto md:max-w-2xl">
    <div className="mb-5 flex items-center gap-2 pr-16">
     <button type="button" onClick={()=>navigate('/')} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pr-3.5 pl-2.5 text-sm font-semibold backdrop-blur-sm"><ArrowLeft className="h-4 w-4"/>{text('Back','กลับ')}</button>
     <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold backdrop-blur-sm"><Building2 className="h-3.5 w-3.5"/>{text('Office','ออฟฟิศ')}</span>
    </div>
    <p className="text-sm font-medium text-blue-50">{nowDate.toLocaleDateString(th?'th-TH':'en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'Asia/Bangkok'})}</p>
    <h1 className="text-[40px] leading-none font-extrabold tabular-nums">{nowDate.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'})}</h1>
    <div className="mt-4 grid grid-cols-2 gap-2">
     {[[text('Today','วันนี้'),hours(todayMin)],[text('This week','สัปดาห์นี้'),hours((state?.weekMin??0)+live)]].map(([k,v])=><div key={k} className="rounded-2xl bg-white/15 px-3 py-2.5 backdrop-blur-sm"><p className="text-[11px] font-medium text-blue-50">{k}</p><p className="text-lg font-extrabold tabular-nums">{state?.open?v:'–'}<span className="text-xs font-semibold text-blue-100"> {text('h','ชม.')}</span></p></div>)}
    </div>
   </div>
  </header>
  <section className="relative -mt-12 space-y-4 px-4 md:mx-auto md:max-w-2xl">
   {state===null&&!error&&<div className={card+' flex items-center gap-3 text-slate-500'}><Loader2 className="h-5 w-5 animate-spin text-blue-600"/>{text('Loading…','กำลังโหลด…')}</div>}
   {error&&<p role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 shadow-md shadow-slate-200/60"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span>{error}</span></p>}
   {done&&<p role="status" className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 shadow-md shadow-slate-200/60"><CheckCircle2 className="h-5 w-5 shrink-0"/>{done==='in'?text('Clocked in. Have a good day!','ลงเวลาเข้าแล้ว ขอให้เป็นวันที่ดี!'):text('Clocked out. Thanks for today!','ลงเวลาออกแล้ว ขอบคุณสำหรับวันนี้!')}</p>}
   {state&&!state.open&&<div className={card+' text-sm text-slate-600'}>{text('Office clock-in is not open for you yet.','ยังไม่เปิดลงเวลาออฟฟิศสำหรับคุณ')}</div>}
   {state?.open&&!state.consented&&<div className={card}>
    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600"><ShieldCheck className="h-6 w-6"/></span>
    <h2 className="mt-3 text-xl font-extrabold text-slate-900">{text('Before you start','ก่อนเริ่มใช้งาน')}</h2>
    <ul className="mt-3 space-y-2 text-sm text-slate-700">
     <li>{text('A selfie each time you clock in or out','รูปเซลฟี่ทุกครั้งที่ลงเวลาเข้าและออก')}</li>
     <li>{text('Works only on TBS WiFi','ใช้ได้เฉพาะ WiFi ของ TBS')}</li>
     <li>{text('Only HR, admin and the CEO see your photos','เฉพาะ HR แอดมิน และ CEO เห็นรูป')}</li>
     <li>{text(`Photos deleted after ${state.settings.photoDays} days`,`ลบรูปหลัง ${state.settings.photoDays} วัน`)}</li>
    </ul>
    <button type="button" disabled={!!busy} onClick={()=>void run('consent',()=>officeAction('consent'))} className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-linear-to-r/srgb from-blue-500 to-indigo-600 py-4 text-base font-extrabold text-white shadow-lg shadow-blue-200 disabled:opacity-70">{busy==='consent'?<Loader2 className="h-5 w-5 animate-spin"/>:<CheckCircle2 className="h-5 w-5"/>}{text('I understand and agree','รับทราบและยินยอม')}</button>
   </div>}
   {ready&&<div className={card}>
    <div className="flex items-center justify-between gap-2">
     <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${state.onNetwork?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-800'}`}>{state.onNetwork?<Wifi className="h-3.5 w-3.5"/>:<WifiOff className="h-3.5 w-3.5"/>}{state.onNetwork?text('On TBS WiFi','เชื่อมต่อ WiFi TBS แล้ว'):text('Not on TBS WiFi','ยังไม่ได้เชื่อมต่อ WiFi TBS')}</span>
     {!state.onNetwork&&<button type="button" disabled={!!busy} onClick={()=>void run('check',loadOffice)} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{busy==='check'?<Loader2 className="h-3.5 w-3.5 animate-spin"/>:<RefreshCw className="h-3.5 w-3.5"/>}{text('Check again','ตรวจอีกครั้ง')}</button>}
    </div>
    <p className="mt-3 text-sm font-semibold text-slate-700">{current?text(`Working since ${clock(current.in)}`,`ทำงานตั้งแต่ ${clock(current.in)}`):text('Not clocked in','ยังไม่ได้ลงเวลา')}</p>
    {!state.onNetwork&&<p className="mt-1 text-xs text-slate-500">{text('Turn off mobile data and join TBS WiFi.','ปิดเน็ตมือถือ แล้วเชื่อมต่อ WiFi TBS')}</p>}
    <button type="button" disabled={!!busy||!state.onNetwork} onClick={()=>takePhoto(current?'out':'in')} className={`mt-4 flex w-full items-center justify-center gap-2.5 rounded-2xl py-4 text-lg font-extrabold text-white shadow-lg transition active:scale-[0.98] disabled:opacity-50 ${current?'bg-linear-to-r/srgb from-rose-500 to-rose-600 shadow-rose-200':'bg-linear-to-r/srgb from-blue-500 to-indigo-600 shadow-blue-200'}`}>
     {busy==='in'||busy==='out'?<Loader2 className="h-5 w-5 animate-spin"/>:current?<LogOut className="h-5 w-5"/>:<LogIn className="h-5 w-5"/>}
     {busy==='in'||busy==='out'?text('Saving…','กำลังบันทึก…'):current?text('Clock out','ลงเวลาออก'):text('Clock in','ลงเวลาเข้า')}
    </button>
    <input ref={camera} type="file" accept="image/*" capture="user" className="hidden" onChange={e=>punch(e.target.files?.[0])}/>
    <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-[11px] leading-snug text-slate-500"><Camera className="mt-px h-3.5 w-3.5 shrink-0 text-blue-600"/>{text('Only HR, admin and the CEO see your photo.','รูปเห็นเฉพาะ HR แอดมิน และ CEO')}</p>
   </div>}
   {ready&&<div className={shell}>
    <h2 className="px-5 pt-5 pb-2 font-bold text-slate-900">{text('Last 2 weeks','2 สัปดาห์ล่าสุด')}</h2>
    {history.length===0&&<p className="px-5 pb-5 text-sm text-slate-500">{text('No days yet.','ยังไม่มีข้อมูล')}</p>}
    <ul className="divide-y divide-slate-100 pb-1">{history.map(s=>{const d=new Date(s.date+'T00:00:00+07:00');return <li key={s.id} className="flex items-center gap-3 px-5 py-3">
     <span className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl ${s.missedOut?'bg-rose-50 text-rose-700':'bg-blue-50 text-blue-700'}`}><span className="text-lg leading-none font-extrabold">{d.toLocaleDateString('en-GB',{day:'numeric',timeZone:'Asia/Bangkok'})}</span><span className="text-[10px] font-bold uppercase">{d.toLocaleDateString(th?'th-TH':'en-GB',{weekday:'short',timeZone:'Asia/Bangkok'})}</span></span>
     <p className="min-w-0 flex-1 text-sm font-semibold tabular-nums text-slate-900">{clock(s.in)} <span className="text-slate-300">→</span> {s.missedOut?<span className="text-rose-600">{text('no clock-out','ไม่ได้ลงเวลาออก')}</span>:clock(s.out)}</p>
     {!s.missedOut&&<p className="text-lg font-extrabold tabular-nums text-slate-900">{hours(s.workedMin)}</p>}
    </li>;})}</ul>
   </div>}
  </section>
 </main>;
}
