import {Suspense,lazy,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {useNavigate,useSearchParams} from 'react-router-dom';
import {createPortal} from 'react-dom';
import {AlertTriangle,ArrowLeft,Bike,BookOpen,Briefcase,Building2,CalendarDays,History,Camera,Car,CarTaxiFront,Check,CheckCircle2,ChevronRight,Clock,ExternalLink,FileText,Flag,Home,ImagePlus,Link2,Loader2,MapPin,Navigation,Paperclip,Plus,Receipt,Search,ShieldCheck,Smartphone,Trash2,X,Landmark} from 'lucide-react';
import {useLanguage} from '@/hooks/useLanguage';
import {crmClients,crmQuotation,type CrmClient,currentPosition,findPlaces,loadTravel,money,prepareFile,readReceipt,receiptUrl,travelAction,TravelError,type Fix,type Place,type ReceiptKind,type ReceiptRead,type RouteOption,type TravelState,type TripDetail,type TripReceipt,type TripStatus,type TripSummary,type TravelMode,flagLabel,tripDate,modeName,monthSummary,perKm,statusLabel} from '@/lib/travel';

import type {T} from '@/lib/travel';
import {errorText} from '@/lib/travelErrors';
import {KBANK,accountText,bankEn} from '@/lib/banks';
import {mapsReady,setMapKey} from '@/lib/routeLine';
const RouteMap=lazy(()=>import('@/components/RouteMap'));
type Run=(fn:()=>Promise<TravelState>)=>Promise<void>;
const ReimbursementForm=lazy(()=>import('@/components/ceo/ReimbursementForm'));
const card='rounded-3xl border border-slate-100 bg-white p-5 shadow-md shadow-slate-200/60';
const input='w-full rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-sky-500';
const primary='flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 py-4 text-[15px] font-bold text-white shadow-lg shadow-sky-600/25 transition active:scale-[.99] disabled:bg-slate-300 disabled:shadow-none';
const secondary='flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-3.5 text-sm font-semibold text-slate-700 transition active:scale-[.99]';
const label='mb-2 block text-[13px] font-semibold text-slate-500';
const kinds:[ReceiptKind,string,string][]=[['toll','Toll','ค่าทางด่วน'],['parking','Parking','ค่าจอดรถ'],['grab','Grab','Grab'],['taxi','Taxi','แท็กซี่'],['other','Other','อื่นๆ']];
const kindName=(k:ReceiptKind,text:T)=>text(...(kinds.find(x=>x[0]===k)!.slice(1) as [string,string]));
const statusTone:Record<TripStatus,string>={open:'bg-sky-100 text-sky-800',submitted:'bg-sky-100 text-sky-800',flagged:'bg-amber-100 text-amber-800',approved:'bg-indigo-100 text-indigo-800',rejected:'bg-rose-100 text-rose-800',paid:'bg-emerald-100 text-emerald-800',cancelled:'bg-slate-100 text-slate-600'};
const mapLink=(lat:number,lng:number)=>`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
const clock=(v:string)=>new Date(v).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'});

function Segmented<V extends string>({options,value,onChange}:{options:[NoInfer<V>,string,React.ReactNode?][];value:V;onChange:(v:V)=>void}){
 return <div className="flex gap-1 rounded-2xl bg-slate-100 p-1">{options.map(([v,l,icon])=><button key={v} type="button" aria-pressed={value===v} onClick={()=>onChange(v)} className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-sm font-semibold transition ${value===v?'bg-white text-sky-700 shadow-sm':'text-slate-500'}`}>{icon}{l}</button>)}</div>;
}

function Tiles<V extends string>({options,value,onChange}:{options:[NoInfer<V>,string,string,React.ReactNode][];value:V;onChange:(v:V)=>void}){
 return <div className={`grid gap-2 ${options.length===3?'grid-cols-3':'grid-cols-2'}`}>{options.map(([v,l,sub,icon])=><button key={v} type="button" aria-pressed={value===v} onClick={()=>onChange(v)} className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 transition ${value===v?'border-sky-500 bg-sky-50 text-sky-800':'border-slate-100 bg-white text-slate-600'}`}>
  <span className={`grid h-9 w-9 place-items-center rounded-xl ${value===v?'bg-sky-600 text-white':'bg-slate-100 text-slate-500'}`}>{icon}</span>
  <span className="text-sm font-bold">{l}</span><span className="text-[11px] text-slate-500">{sub}</span></button>)}</div>;
}

function PlacePicker({text,value,onChange}:{text:T;value:Place|null;onChange:(p:Place|null)=>void}){
 const [way,setWay]=useState<'link'|'search'>('link'),[query,setQuery]=useState(''),[places,setPlaces]=useState<Place[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const isLink=/^https?:\/\//i.test(query.trim());
 const canFind=way==='link'?isLink:query.trim().length>=2;
 const switchWay=(w:'link'|'search')=>{setWay(w);setQuery('');setPlaces(null);setError('');};
 const search=async()=>{if(!canFind)return;setBusy(true);setError('');setPlaces(null);try{const p=await findPlaces(query);setPlaces(p);if(p.length===1)onChange(p[0]);}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
 if(value)return <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-3">
  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-600 text-white"><MapPin className="h-5 w-5"/></span>
  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug text-slate-900">{value.label}</span><a href={mapLink(value.lat,value.lng)} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-700">{text('View on map','ดูบนแผนที่')}<ExternalLink className="h-3 w-3"/></a></span>
  <button type="button" onClick={()=>{onChange(null);setPlaces(null);}} className="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm">{text('Change','เปลี่ยน')}</button></div>;
 return <div className="space-y-2.5">
  <Segmented<'link'|'search'> value={way} onChange={switchWay} options={[['link',text('Maps link','ลิงก์แผนที่'),<Link2 key="l" className="h-4 w-4"/>],['search',text('Search','ค้นหา'),<Search key="s" className="h-4 w-4"/>]]}/>
  <div className="relative">
   {way==='link'?<Link2 className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"/>:<Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"/>}
   <input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search();}}} inputMode={way==='link'?'url':undefined} placeholder={way==='link'?text('Paste the Google Maps link','วางลิงก์ Google Maps'):text('Place name or address','ชื่อสถานที่หรือที่อยู่')} className={input+' pr-14 pl-10'}/>
   <button type="button" onClick={()=>void search()} disabled={busy||!canFind} aria-label={way==='link'?text('Use link','ใช้ลิงก์'):text('Find','ค้นหา')} className="absolute top-1/2 right-1.5 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl bg-sky-600 text-white transition disabled:bg-slate-200 disabled:text-slate-400">{busy?<Loader2 className="h-5 w-5 animate-spin"/>:way==='link'?<Check className="h-5 w-5"/>:<ChevronRight className="h-5 w-5"/>}</button>
  </div>
  {way==='link'&&!error&&!(query.trim()&&!isLink)&&<p className="flex flex-wrap items-center gap-x-1 text-xs text-slate-500">{text('Open the place in Google Maps, tap Share, then Copy link.','เปิดสถานที่ใน Google Maps กด แชร์ แล้ว คัดลอกลิงก์')}<a href="https://maps.google.com" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-sky-700">{text('Open Google Maps','เปิด Google Maps')}<ExternalLink className="h-3 w-3"/></a></p>}
  {way==='link'&&query.trim()&&!isLink&&<p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{text('This is not a link. Use Search for names and addresses.','นี่ไม่ใช่ลิงก์ ใช้ ค้นหา สำหรับชื่อหรือที่อยู่')}</p>}
  {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{errorText(error,text)}</p>}
  {places?.length===0&&<p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">{way==='link'?text('No place found in this link. Try Search.','ไม่พบสถานที่ในลิงก์นี้ ลอง ค้นหา'):text('No place found. Try the full address or a Google Maps link.','ไม่พบสถานที่ ลองพิมพ์ที่อยู่เต็ม หรือใช้ลิงก์ Google Maps')}</p>}
  {places&&places.length>1&&<div className="overflow-hidden rounded-2xl border border-slate-200"><p className="bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500">{text('Choose the right place','เลือกสถานที่ที่ถูกต้อง')}</p>
   <ul className="divide-y divide-slate-100">{places.map(p=><li key={`${p.lat},${p.lng}`}><button type="button" onClick={()=>onChange(p)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-sky-50"><MapPin className="h-4 w-4 shrink-0 text-sky-600"/><span className="flex-1">{p.label}</span><ChevronRight className="h-4 w-4 text-slate-300"/></button></li>)}</ul></div>}
 </div>;
}

type ClientChoice={name:string;quote:string|null;newQuote?:{leadId?:number;clientName:string;companyName:string;requestKey:string}};
const quoteFor=async(c:ClientChoice)=>c.newQuote?crmQuotation(c.newQuote):c.quote??'';
const clientTitle=(c:CrmClient)=>c.company||c.name;

function ClientPicker({text,deal,value,onChange,white}:{text:T;deal:boolean;value:ClientChoice|null;onChange:(c:ClientChoice|null)=>void;white?:boolean}){
 const [query,setQuery]=useState(''),[list,setList]=useState<CrmClient[]|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[manual,setManual]=useState(false),[name,setName]=useState(''),[ref,setRef]=useState('');
 const requestKey=useMemo(()=>crypto.randomUUID(),[]);
 const seq=useRef(0);
 useEffect(()=>{if(manual)return;const n=++seq.current;const t=setTimeout(async()=>{setBusy(true);setError('');try{const l=await crmClients(query.trim());if(n===seq.current)setList(l);}catch(e){if(n!==seq.current)return;const x=e as TravelError;setError(x.message);if(x.status===404||x.status===503)setManual(true);}finally{if(n===seq.current)setBusy(false);}},query?400:0);return()=>clearTimeout(t);},[query,manual]);
 const typed=(n:string,r:string)=>{setName(n);setRef(r);onChange(n.trim()?{name:n.trim(),quote:deal&&r.trim()?r.trim():null}:null);};
 const field=input+(white?' bg-white':'');
 if(manual)return <div className="space-y-2">
  {error&&<p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">{errorText(error,text)}</p>}
  <div className="relative"><Briefcase className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={name} maxLength={160} onChange={e=>typed(e.target.value,ref)} aria-label={text('Client','ลูกค้า')} placeholder={text('Company or contact name','ชื่อบริษัทหรือผู้ติดต่อ')} className={field+' pl-10'}/></div>
  {deal&&<input value={ref} maxLength={120} onChange={e=>typed(name,e.target.value)} aria-label={text('Quotation no. (optional)','เลขใบเสนอราคา (ไม่บังคับ)')} placeholder={text('Quotation no. (optional)','เลขใบเสนอราคา (ไม่บังคับ)')} className={field}/>}
 </div>;
 if(value)return <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-3">
  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-600 text-white"><Briefcase className="h-5 w-5"/></span>
  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug text-slate-900">{value.name}</span>
   {deal&&<span className="mt-0.5 block text-xs font-medium text-sky-800">{value.newQuote?text('New quotation · the CRM gives the number when you continue','ใบเสนอราคาใหม่ · CRM จะออกเลขให้เมื่อกดต่อไป'):value.quote?text(`Quotation ${value.quote}`,`ใบเสนอราคา ${value.quote}`):''}</span>}</span>
  <button type="button" onClick={()=>onChange(null)} className="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm">{text('Change','เปลี่ยน')}</button></div>;
 const fresh=(c:{leadId:number|null;name:string;company:string})=>({leadId:c.leadId??undefined,clientName:c.name||c.company,companyName:c.company,requestKey});
 const pick=(c:CrmClient,quote:string|null,isNew=false)=>onChange({name:clientTitle(c),quote,...(isNew?{newQuote:fresh(c)}:{})});
 const q=query.trim();
 return <div className="space-y-2.5">
  <div className="relative"><Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={query} maxLength={80} onChange={e=>setQuery(e.target.value)} aria-label={text('Search my CRM clients','ค้นหาลูกค้าของฉันใน CRM')} placeholder={text('Search my CRM clients','ค้นหาลูกค้าของฉันใน CRM')} className={field+' pr-10 pl-10'}/>{busy&&<Loader2 className="absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400"/>}</div>
  {error&&<p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{errorText(error,text)}</p>}
  {list&&<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
   {list.map(c=><li key={`${c.leadId??'q'}-${clientTitle(c)}-${c.quotations[0]?.number??''}`} className="px-4 py-3">
    {deal?<><p className="text-sm font-semibold text-slate-900">{clientTitle(c)}{c.company&&c.name&&c.company!==c.name&&<span className="font-normal text-slate-500"> · {c.name}</span>}</p>
     <div className="mt-2 flex flex-wrap gap-1.5">{c.quotations.map(x=><button key={x.number} type="button" onClick={()=>pick(c,x.number)} className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100">{x.number} · {x.status}</button>)}
      <button type="button" onClick={()=>pick(c,null,true)} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"><Plus className="h-3 w-3"/>{text('New quotation','ใบเสนอราคาใหม่')}</button></div></>
    :<button type="button" onClick={()=>pick(c,null)} className="flex w-full items-center gap-3 text-left text-sm"><span className="flex-1 font-semibold text-slate-900">{clientTitle(c)}{c.company&&c.name&&c.company!==c.name&&<span className="font-normal text-slate-500"> · {c.name}</span>}</span><ChevronRight className="h-4 w-4 text-slate-300"/></button>}
   </li>)}
   {list.length===0&&<li className="px-4 py-3 text-xs text-slate-500">{q?text('None of your CRM clients match.','ไม่พบลูกค้าของคุณใน CRM'):text('You have no clients in the CRM yet.','ยังไม่มีลูกค้าของคุณใน CRM')}</li>}
   {q.length>=2&&<li><button type="button" onClick={()=>onChange({name:q,quote:null,...(deal?{newQuote:fresh({leadId:null,name:q,company:q})}:{})})} className="flex w-full items-center gap-2 bg-slate-50 px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100"><Plus className="h-4 w-4"/>{deal?text(`New client “${q}” with a new quotation`,`ลูกค้าใหม่ “${q}” พร้อมใบเสนอราคาใหม่`):text(`New client “${q}”`,`ลูกค้าใหม่ “${q}”`)}</button></li>}
  </ul></div>}
 </div>;
}

const modeTiles=(state:TravelState,text:T):[TravelMode,string,string,React.ReactNode][]=>[['car',text('My car','รถส่วนตัว'),text(`฿${money(state.settings.rate)}/km`,`฿${money(state.settings.rate)}/กม.`),<Car key="c" className="h-5 w-5"/>],...(state.settings.motorcycleRate?[['motorcycle',text('Motorcycle','มอเตอร์ไซค์'),text(`฿${money(state.settings.motorcycleRate)}/km`,`฿${money(state.settings.motorcycleRate)}/กม.`),<Bike key="m" className="h-5 w-5"/>] as [TravelMode,string,string,React.ReactNode]]:[]),['grab','Grab',text('By receipt','ตามใบเสร็จ'),<Smartphone key="g" className="h-5 w-5"/>],['taxi',text('Taxi','แท็กซี่'),text('By receipt','ตามใบเสร็จ'),<CarTaxiFront key="t" className="h-5 w-5"/>]];

function StartForm({state,text,run}:{state:TravelState;text:T;run:Run}){
 const [client,setClient]=useState<ClientChoice|null>(null),[place,setPlace]=useState<Place|null>(null),[purpose,setPurpose]=useState<'deal'|'care'>('deal');
 const [mode,setMode]=useState<TravelMode>('car'),[appointment,setAppointment]=useState(''),[from,setFrom]=useState<'office'|'home'>('office');
 const homeOk=!!appointment&&appointment<state.settings.homeCutoff;
 useEffect(()=>{if(!homeOk&&from==='home')setFrom('office');},[homeOk,from]);
 const needPlace=mode==='car'||mode==='motorcycle';
 const ready=client&&(place||!needPlace)&&appointment;
 const missing=!client?text('Choose the client','เลือกลูกค้า'):!place&&needPlace?text('Choose where you are going','เลือกสถานที่ที่จะไป'):!appointment?text('Add the appointment time','ใส่เวลานัด'):'';
 const [choice,setChoice]=useState<{body:Record<string,unknown>;options:RouteOption[];pick:number}|null>(null);
 const send=async(body:Record<string,unknown>)=>{const s=await travelAction('start',body);setChoice(s.routeChoice?.options?.length?{body,options:s.routeChoice.options,pick:0}:null);return s;};
 const start=()=>run(async()=>{
  const pos=from==='home'?await currentPosition():null;
  const dealRef=purpose==='deal'?await quoteFor(client!):'';
  return send({purpose,dealRef,mode,startFrom:from,clientName:client!.name,...(place?{destLat:place.lat,destLng:place.lng,destLabel:place.label}:{}),appointment,...(pos?{lat:pos.lat,lng:pos.lng,accuracy:pos.accuracy}:{})});
 });
 if(choice)return <section className={card+' space-y-5'}>
  <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-700"><Navigation className="h-5 w-5"/></span><div className="flex-1"><h2 className="text-lg font-bold text-slate-900">{text('Which way will you drive?','จะขับทางไหน')}</h2><p className="text-xs text-slate-500">{text('We pay the km of the route you pick.','จ่ายตามระยะของเส้นทางที่เลือก')}</p></div>
   <button type="button" onClick={()=>setChoice(null)} aria-label={text('Back','กลับ')} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600"><ArrowLeft className="h-4 w-4"/></button></div>
  <p className="truncate text-[13px] font-semibold text-slate-500">{from==='home'?text('Home','บ้าน'):text('Office','ออฟฟิศ')} → {String(choice.body.clientName)}</p>
  <RoutePicker options={choice.options} value={choice.pick} onChange={pick=>setChoice({...choice,pick})} text={text}/>
  <button type="button" onClick={()=>void run(()=>send({...choice.body,route:choice.options[choice.pick]}))} className={primary}><Navigation className="h-5 w-5"/>{text('Start trip','เริ่มเดินทาง')}</button>
 </section>;
 return <section className={card+' space-y-6'}>
  <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-100 text-sky-700"><Navigation className="h-5 w-5"/></span><div><h2 className="text-lg font-bold text-slate-900">{text('Start a trip','เริ่มทริป')}</h2><p className="text-xs text-slate-500">{text('Tap start when you leave. Distance is measured by road.','กดเริ่มตอนออกเดินทาง ระบบวัดระยะตามถนนจริง')}</p></div></div>
  <div><span className={label}>{text('Purpose','วัตถุประสงค์')}</span><Segmented<'deal'|'care'> value={purpose} onChange={p=>{setPurpose(p);setClient(null);}} options={[['deal',text('Close a deal','ปิดดีล')],['care',text('Customer care','ดูแลลูกค้า')]]}/></div>
  <div><span className={label}>{text('Client','ลูกค้า')}</span><ClientPicker key={purpose} text={text} deal={purpose==='deal'} value={client} onChange={setClient}/></div>
  <div><span className={label}>{text('Where are you going?','ไปที่ไหน')}{!needPlace&&<span className="font-normal text-slate-400"> · {text('optional','ไม่บังคับ')}</span>}</span><PlacePicker text={text} value={place} onChange={setPlace}/></div>
  <div><span className={label}>{text('Travel by','เดินทางโดย')}</span><Tiles<TravelMode> value={mode} onChange={setMode} options={modeTiles(state,text)}/></div>
  <div><label className={label} htmlFor="travel-time">{text('Appointment time','เวลานัด')}</label>
   <div className="relative"><Clock className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"/><input id="travel-time" type="time" value={appointment} onChange={e=>setAppointment(e.target.value)} className={input+' pl-10'}/></div></div>
  {homeOk&&<div><span className={label}>{text('Leaving from','ออกเดินทางจาก')}</span><Segmented<'office'|'home'> value={from} onChange={setFrom} options={[['office',text('Office','ออฟฟิศ'),<Building2 key="o" className="h-4 w-4"/>],['home',text('Home','บ้าน'),<Home key="h" className="h-4 w-4"/>]]}/>
   {from==='home'&&<p className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">{text('From home: we save where you are. Paid up to the office-to-client distance.','เริ่มจากบ้าน: ระบบบันทึกตำแหน่งตอนนี้ จ่ายไม่เกินระยะออฟฟิศถึงลูกค้า')}</p>}</div>}
  <div className="space-y-2"><button type="button" disabled={!ready} onClick={()=>void start()} className={primary}><Navigation className="h-5 w-5"/>{text('Start trip','เริ่มเดินทาง')}</button>
   {missing&&<p className="text-center text-xs text-slate-400">{missing}</p>}</div>
 </section>;
}

function AddReceipt({trip,text,run}:{trip:TripDetail;text:T;run:Run}){
 const ref=useRef<HTMLInputElement>(null),library=useRef<HTMLInputElement>(null);
 const [file,setFile]=useState<{mime:string;content:string;preview:string}|null>(null),[reading,setReading]=useState(false),[kind,setKind]=useState<ReceiptKind>(perKm(trip.mode)?'toll':trip.mode as ReceiptKind),[amount,setAmount]=useState(''),[read,setRead]=useState<{read:ReceiptRead;sig:string}|null>(null),[error,setError]=useState('');
 const pick=async(f:File|undefined)=>{
  if(!f)return;setError('');setReading(true);
  try{const p=await prepareFile(f);setFile(p);const r=await readReceipt(p.mime,p.content).catch(()=>null);setRead(r);if(r?.read.amount)setAmount(String(r.read.amount));if(r?.read.kind)setKind(r.read.kind);}
  catch(e){setError((e as Error).message);}finally{setReading(false);if(ref.current)ref.current.value='';if(library.current)library.current.value='';}
 };
 const clear=()=>{if(file?.preview)URL.revokeObjectURL(file.preview);setFile(null);setAmount('');setRead(null);};
 const value=Number(amount);
 const got=read?.read;
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'});
 const wrongType=(k:ReceiptKind)=>(perKm(trip.mode)&&['grab','taxi'].includes(k))||(trip.mode==='grab'&&['taxi','parking'].includes(k))||(trip.mode==='taxi'&&['grab','parking'].includes(k));
 const warnings=[
  got?.isReceipt===false&&text("This doesn't look like a receipt. If you save it, accounting will check the trip.",'รูปนี้ดูไม่ใช่ใบเสร็จ ถ้าบันทึก ฝ่ายบัญชีจะตรวจทริปนี้'),
  got?.date&&got.date!==trip.date&&text(`Dated ${got.date}, not the trip day.`,`ลงวันที่ ${got.date} ไม่ใช่วันเดินทาง`),
  got?.amount!=null&&value>0&&Math.abs(got.amount-value)>=0.005&&text(`Photo reads ฿${money(got.amount)}. Accounting will check.`,`รูปอ่านได้ ฿${money(got.amount)} บัญชีจะตรวจ`),
  wrongType(kind)&&text('Doesn’t match how you travelled.','ไม่ตรงกับวิธีเดินทาง'),
 ].filter(Boolean) as string[];
 const twin=trip.receipts.find(r=>r.kind===kind&&Math.abs(Number(r.amount)-value)<0.005);
 const [asking,setAsking]=useState(false);
 const save=(separate=false)=>run(async()=>{const s=await travelAction('receipt-add',{tripId:trip.id,kind,mime:file!.mime,content:file!.content,amount:value,...(separate?{separate:true}:{}),...(read?{read:read.read,readSig:read.sig}:{})});setAsking(false);clear();return s;});
 const attach=(receiptId:string)=>run(async()=>{const s=await travelAction('receipt-proof-add',{tripId:trip.id,receiptId,mime:file!.mime,content:file!.content});setAsking(false);clear();return s;});
 return <>
  <input ref={ref} type="file" accept="image/*" capture="environment" className="hidden" onChange={e=>void pick(e.target.files?.[0])}/>
  <input ref={library} type="file" accept="image/*,application/pdf" className="hidden" onChange={e=>void pick(e.target.files?.[0])}/>
  {!file&&(reading?<div className="flex aspect-[3/4] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/60 text-sky-700"><Loader2 className="h-6 w-6 animate-spin"/><span className="text-xs font-bold">{text('Reading…','กำลังอ่าน…')}</span></div>
   :<div className="flex aspect-[3/4] flex-col overflow-hidden rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/60 text-sky-700">
    <button type="button" onClick={()=>ref.current?.click()} className="flex flex-1 flex-col items-center justify-center gap-1 transition active:bg-sky-100"><Camera className="h-5 w-5"/><span className="text-xs font-bold">{text('Camera','ถ่ายรูป')}</span></button>
    <span className="mx-3 border-t border-dashed border-sky-200"/>
    <button type="button" onClick={()=>library.current?.click()} className="flex flex-1 flex-col items-center justify-center gap-1 transition active:bg-sky-100"><ImagePlus className="h-5 w-5"/><span className="text-xs font-bold">{text('Photos','เลือกรูป')}</span></button>
   </div>)}
  {error&&<p className="col-span-full rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorText(error,text)}</p>}
  {file&&<div className="col-span-full space-y-3 rounded-2xl bg-slate-50 p-3">
   <div className="flex gap-3">{file.preview?<img src={file.preview} alt="" className="h-28 w-20 rounded-xl object-cover shadow-sm"/>:<span className="grid h-28 w-20 place-items-center rounded-xl bg-white text-xs font-bold text-slate-500">PDF</span>}
    <div className="min-w-0 flex-1 space-y-2">
     <div className="flex flex-wrap gap-1.5">{kinds.map(([v,en,th])=><button key={v} type="button" aria-pressed={kind===v} onClick={()=>setKind(v)} className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${kind===v?'bg-sky-600 text-white':'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{text(en,th)}</button>)}</div>
     <label className="relative block"><span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg font-bold text-slate-400">฿</span><input inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value.replace(/[^0-9.]/g,''))} placeholder="0.00" aria-label={text('Amount','จำนวนเงิน')} className={input+' bg-white py-2.5 pl-9 text-right text-xl font-bold'}/></label>
    </div></div>
   {(got?.merchant||got?.time||got?.ref)&&<p className="text-xs text-slate-500">{[got.merchant,got.date&&got.time?`${got.date} ${got.time}`:got.time,got.ref&&`#${got.ref}`].filter(Boolean).join(' · ')}</p>}
   {warnings.map(w=><p key={w} className="flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800"><Flag className="mt-0.5 h-3 w-3 shrink-0"/>{w}</p>)}
   <p className="text-xs text-slate-500">{got?.amount?<span className="font-semibold text-emerald-700">{text('Amount read from the photo. ','อ่านยอดจากรูปแล้ว ')}</span>:null}{got?.amount?text('Fix it if it is wrong.','แก้ได้ถ้าไม่ถูก'):text('Type the amount on the receipt.','พิมพ์ยอดเงินตามใบเสร็จ')}</p>
   {['toll','parking','other'].includes(kind)&&<p className="flex items-start gap-2 rounded-xl bg-amber-100 px-3 py-2.5 text-xs font-bold text-amber-900 ring-1 ring-amber-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"/>{text('Keep the paper receipt for accounting.','เก็บใบเสร็จตัวจริงไว้ให้บัญชี')}</p>}
   {asking&&twin?<div className="space-y-2 rounded-2xl bg-white p-3 shadow-sm ring-2 ring-amber-300">
    <p className="flex items-start gap-2 text-sm font-bold text-slate-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"/>{text(`Same as your ฿${money(twin.amount)} ${kindName(twin.kind,text)} receipt?`,`ซ้ำกับใบ ${kindName(twin.kind,text)} ฿${money(twin.amount)} ไหม`)}</p>
    <p className="text-xs text-slate-500">{text('e.g. Grab message + bank slip.','เช่น ข้อความ Grab + สลิป')}</p>
    <button type="button" onClick={()=>void attach(twin.id)} className="flex w-full items-center gap-3 rounded-xl bg-emerald-600 px-3 py-2.5 text-left text-white"><Paperclip className="h-5 w-5 shrink-0"/><span><span className="block text-sm font-bold">{text('Same payment','ครั้งเดียวกัน')}</span><span className="block text-[11px] text-emerald-50">{text('Attach as proof. Counted once.','แนบเป็นหลักฐาน นับเงินครั้งเดียว')}</span></span></button>
    <button type="button" onClick={()=>void save(true)} className="flex w-full items-center gap-3 rounded-xl bg-slate-100 px-3 py-2.5 text-left text-slate-800"><Plus className="h-5 w-5 shrink-0"/><span><span className="block text-sm font-bold">{text('A different payment','คนละครั้ง')}</span><span className="block text-[11px] text-slate-500">{text(`Add another ฿${money(value)}, e.g. the toll on the way back.`,`เพิ่มอีก ฿${money(value)} เช่น ทางด่วนขากลับ`)}</span></span></button>
   </div>
   :<div className="flex gap-2"><button type="button" disabled={!(value>0&&value<=100000)} onClick={()=>twin?setAsking(true):void save()} className="flex-1 rounded-2xl bg-sky-600 py-3 text-sm font-bold text-white disabled:bg-slate-300">{text('Save receipt','บันทึกใบเสร็จ')}</button><button type="button" onClick={()=>{setAsking(false);clear();}} className="rounded-2xl bg-white px-5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">{text('Cancel','ยกเลิก')}</button></div>}
  </div>}
 </>;
}

function useReceiptImage(id:string){
 const [url,setUrl]=useState('');
 useEffect(()=>{let u='';let active=true;receiptUrl(id).then(x=>{u=x;if(active)setUrl(x);else URL.revokeObjectURL(x);}).catch(()=>undefined);return()=>{active=false;if(u)URL.revokeObjectURL(u);};},[id]);
 return url;
}

function Shot({id,mime,className}:{id:string;mime:string;className:string}){
 const url=useReceiptImage(id);
 if(mime==='application/pdf')return <a href={url||undefined} target="_blank" rel="noreferrer" className={`grid place-items-center bg-white text-xs font-bold text-slate-500 ${className}`}>PDF</a>;
 return url?<a href={url} target="_blank" rel="noreferrer" className={className}><img src={url} alt="" className="h-full w-full object-cover"/></a>:<span className={`grid place-items-center bg-slate-100 ${className}`}><Receipt className="h-6 w-6 text-slate-300"/></span>;
}

function GrabTip({text}:{text:T}){
 const [big,setBig]=useState(false);
 return <div className="mb-3 flex items-center gap-3 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
  <button type="button" onClick={()=>setBig(true)} aria-label={text('See example','ดูตัวอย่าง')} className="shrink-0"><img src="/grab-slip-example.png" alt="" className="h-20 w-11 rounded-lg object-cover object-top shadow-sm ring-1 ring-emerald-200"/></button>
  <span className="min-w-0"><span className="block text-sm font-extrabold text-emerald-900">{text('Grab: send this screen','Grab: ส่งหน้านี้')}</span><span className="block text-xs text-emerald-800">{text('Grab app → Activity → tap the trip → screenshot.','แอป Grab → กิจกรรม → แตะทริป → แคปหน้าจอ')}</span><button type="button" onClick={()=>setBig(true)} className="mt-1 text-xs font-bold text-emerald-700 underline">{text('See example','ดูตัวอย่าง')}</button></span>
  {big&&createPortal(<div role="dialog" aria-modal="true" aria-label={text('Example','ตัวอย่าง')} onClick={()=>setBig(false)} className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6"><img src="/grab-slip-example.png" alt={text('Grab trip screen example','ตัวอย่างหน้าทริป Grab')} className="max-h-[85dvh] w-auto rounded-2xl bg-white shadow-2xl"/></div>,document.body)}
 </div>;
}

function ReceiptTile({trip,receipt,text,run}:{trip:TripDetail;receipt:TripReceipt;text:T;run:Run}){
 const url=useReceiptImage(receipt.id);
 const [open,setOpen]=useState(false);
 const proofs=receipt.proofs?.length??0;
 return <>
  <button type="button" onClick={()=>setOpen(true)} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-slate-100 text-left shadow-sm">
   {receipt.mime==='application/pdf'?<span className="flex h-full flex-col items-center justify-center gap-1 bg-white pb-10 text-slate-500"><FileText className="h-8 w-8"/><span className="text-xs font-bold">PDF</span></span>:url?<img src={url} alt="" className="h-full w-full object-cover"/>:<span className="grid h-full place-items-center"><Receipt className="h-6 w-6 text-slate-300"/></span>}
   {proofs>0&&<span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm"><Paperclip className="h-3 w-3"/>{proofs}</span>}
   <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 to-transparent px-2 pt-6 pb-1.5 text-white"><span className="block text-[11px] font-medium opacity-90">{kindName(receipt.kind,text)}{receipt.needsOriginal?' · '+text('paper','ตัวจริง'):''}</span><span className="block text-sm font-bold">฿{money(receipt.amount)}</span></span>
  </button>
  {open&&createPortal(<ReceiptSheet trip={trip} receipt={receipt} text={text} run={run} onClose={()=>setOpen(false)}/>,document.body)}
 </>;
}

function ReceiptSheet({trip,receipt,text,run,onClose}:{trip:TripDetail;receipt:TripReceipt;text:T;run:Run;onClose:()=>void}){
 const ref=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
 const proofs=receipt.proofs??[];
 const add=async(f:File|undefined)=>{if(!f)return;setError('');setBusy(true);try{const p=await prepareFile(f);if(p.preview)URL.revokeObjectURL(p.preview);await run(()=>travelAction('receipt-proof-add',{tripId:trip.id,receiptId:receipt.id,mime:p.mime,content:p.content}));}catch(e){setError((e as Error).message);}finally{setBusy(false);if(ref.current)ref.current.value='';}};
 return <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center" onClick={onClose}>
  <div role="dialog" aria-modal="true" aria-label={kindName(receipt.kind,text)} onClick={e=>e.stopPropagation()} className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-3xl">
   <span className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-slate-200 sm:hidden"/>
   <div className="flex items-start justify-between gap-3">
    <div><p className="text-xs font-bold text-slate-500">{kindName(receipt.kind,text)}</p><p className="text-3xl font-extrabold text-slate-900">฿{money(receipt.amount)}</p><p className="text-[11px] font-semibold text-emerald-700">{text('Counted once in your claim','นับในยอดเบิกครั้งเดียว')}</p></div>
    <button type="button" aria-label={text('Close','ปิด')} onClick={onClose} className="rounded-full bg-slate-100 p-1.5 text-slate-500"><X className="h-4 w-4"/></button>
   </div>
   <div className="mt-4 grid grid-cols-3 gap-2">
    <div className="relative"><Shot id={receipt.id} mime={receipt.mime} className="block aspect-[3/4] overflow-hidden rounded-2xl ring-2 ring-sky-500"/><span className="absolute inset-x-1.5 bottom-1.5 rounded-full bg-sky-600 py-0.5 text-center text-[10px] font-bold text-white">{text('Receipt','ใบเสร็จ')}</span></div>
    {proofs.map(p=><div key={p.id} className="relative"><Shot id={p.id} mime={p.mime} className="block aspect-[3/4] overflow-hidden rounded-2xl ring-1 ring-slate-200"/><span className="absolute inset-x-1.5 bottom-1.5 rounded-full bg-emerald-500 py-0.5 text-center text-[10px] font-bold text-white">{text('Proof','หลักฐาน')}</span></div>)}
    <button type="button" disabled={busy} onClick={()=>ref.current?.click()} className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/60 px-2 text-center text-emerald-700 disabled:opacity-50">{busy?<Loader2 className="h-5 w-5 animate-spin"/>:<Paperclip className="h-5 w-5"/>}<span className="text-[11px] leading-tight font-bold">{text('Add proof','เพิ่มหลักฐาน')}</span></button>
   </div>
   <input ref={ref} type="file" accept="image/*,application/pdf" className="hidden" onChange={e=>void add(e.target.files?.[0])}/>
   <p className="mt-3 rounded-2xl bg-emerald-50 p-3 text-xs text-emerald-900">{text('Proof for this payment. Doesn’t add money.','หลักฐานการจ่ายนี้ ไม่เพิ่มยอดเงิน')}</p>
   {error&&<p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorText(error,text)}</p>}
   {confirm?<div className="mt-3 flex gap-2"><button type="button" onClick={()=>void run(()=>travelAction('receipt-remove',{tripId:trip.id,receiptId:receipt.id})).then(onClose)} className="flex-1 rounded-2xl bg-rose-600 py-3 text-sm font-bold text-white">{text('Remove receipt','ลบใบเสร็จ')}</button><button type="button" onClick={()=>setConfirm(false)} className="rounded-2xl bg-slate-100 px-5 text-sm font-semibold text-slate-700">{text('Keep','เก็บไว้')}</button></div>
    :<button type="button" onClick={()=>setConfirm(true)} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-semibold text-rose-600"><Trash2 className="h-4 w-4"/>{text('Remove this receipt','ลบใบเสร็จนี้')}</button>}
  </div>
 </div>;
}

type Node={key:string;title:string;sub?:string;icon:React.ReactNode;state:'done'|'next'|'todo';at?:string;leg?:{km:number;amount:number;capped:boolean;via?:string|null};plan?:{km:number;via?:string|null};stopId?:number;manual?:'far'|'nogps'};

function OpenTrip({trip,text,run,onForm}:{trip:TripDetail;text:T;run:Run;onForm:()=>void}){
 const [adding,setAdding]=useState(false),[client,setClient]=useState<ClientChoice|null>(null),[place,setPlace]=useState<Place|null>(null),[confirmCancel,setConfirmCancel]=useState(false);
 const [noGps,setNoGps]=useState<{action:'arrive'|'return';stopId?:number;forgot?:boolean;far?:Fix}|null>(null),[reason,setReason]=useState('');
 const [zero,setZero]=useState(false);
 const noReceipt=!perKm(trip.mode)&&trip.receipts.length===0;
 const [choice,setChoice]=useState<{action:'arrive'|'return';body:Record<string,unknown>;options:RouteOption[];pick:number}|null>(null);
 const helpRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(noGps)helpRef.current?.scrollIntoView({block:'center',behavior:'smooth'});},[noGps]);
 const last=trip.points[trip.points.length-1];
 const back=last?.kind==='return_office';
 const next=back?undefined:trip.stops.find(s=>!s.arrivedAt);
 const arrived=trip.points.some(p=>p.kind==='arrive');
 const gpsCheck=async(p:Fix,go:()=>Promise<TravelState>)=>{
  if(p.accuracy>100&&!window.confirm(text(`GPS is weak (±${p.accuracy} m). Continue?`,`GPS ไม่แม่น (±${p.accuracy} ม.) ไปต่อไหม`)))throw new TravelError(text('Try again when GPS is better.','ลองใหม่เมื่อ GPS ดีขึ้น'),0);
  return go();
 };
 const locate=async(target:{action:'arrive'|'return';stopId?:number})=>{try{return await currentPosition();}catch(e){setNoGps(target);throw e;}};
 const checkIn=async(action:'arrive'|'return',body:Record<string,unknown>)=>{const s=await travelAction(action,body);if(s.routeChoice?.options?.length)setChoice({action,body,options:s.routeChoice.options,pick:0});return s;};
 const arrive=(stopId:number)=>run(async()=>{const p=await locate({action:'arrive',stopId});return gpsCheck(p,()=>checkIn('arrive',{tripId:trip.id,stopId,prevPointId:last.id,...p}).then(s=>{setNoGps(null);setReason('');return s;}).catch(e=>{if((e as TravelError).distanceM)setNoGps({action:'arrive',stopId,far:p});throw e;}));});
 const checkInHere=()=>run(async()=>{const s=await checkIn('arrive',{tripId:trip.id,stopId:noGps!.stopId,prevPointId:last.id,...noGps!.far,farReason:reason.trim()});setNoGps(null);setReason('');return s;});
 const ret=()=>run(async()=>{const p=await locate({action:'return'});return gpsCheck(p,()=>checkIn('return',{tripId:trip.id,prevPointId:last.id,...p}));});
 const withoutGps=()=>run(async()=>{const s=await checkIn(noGps!.action,{tripId:trip.id,prevPointId:last.id,...(noGps!.stopId!=null?{stopId:noGps!.stopId}:{}),manualReason:reason.trim()});setNoGps(null);setReason('');return s;});
 const choose=()=>run(async()=>{const c=choice!;const s=await travelAction(c.action,{...c.body,route:c.options[c.pick]});setChoice(s.routeChoice?.options?.length?{...c,options:s.routeChoice.options,pick:0}:null);return s;});
 const [stopChoice,setStopChoice]=useState<{body:Record<string,unknown>;options:RouteOption[];pick:number}|null>(null);
 const sendStop=async(body:Record<string,unknown>)=>{const s=await travelAction('add-stop',body);if(s.routeChoice?.options?.length)setStopChoice({body,options:s.routeChoice.options,pick:0});else{setStopChoice(null);setAdding(false);setClient(null);setPlace(null);}return s;};
 const perKmTrip=trip.mode==='car'||trip.mode==='motorcycle';
 const addStop=()=>run(async()=>{const dealRef=trip.purpose==='deal'?await quoteFor(client!):'';return sendStop({tripId:trip.id,dealRef,clientName:client!.name,...(place?{destLat:place.lat,destLng:place.lng,destLabel:place.label}:{})});});
 const legTo=(pointId?:number)=>pointId==null?undefined:trip.legs.find(l=>l.to===pointId);
 const startPoint=trip.points[0];
 const nodes:Node[]=[
  {key:'start',title:trip.startFrom==='home'?text('Left home','ออกจากบ้าน'):text('Left the office','ออกจากออฟฟิศ'),icon:trip.startFrom==='home'?<Home className="h-4 w-4"/>:<Building2 className="h-4 w-4"/>,state:'done',at:startPoint?.at},
  ...trip.stops.map(s=>{const p=trip.points.find(x=>x.kind==='arrive'&&x.stopId===s.id);return {key:`s${s.id}`,title:s.clientName,sub:s.label,icon:s.arrivedAt?<Check className="h-4 w-4"/>:<MapPin className="h-4 w-4"/>,state:s.arrivedAt?'done':next?.id===s.id?'next':'todo',at:p?.at,leg:legTo(p?.id),plan:s.planKm!=null?{km:s.planKm,via:s.planVia}:undefined,stopId:s.id,manual:p?.manualReason?p.accuracy!=null?'far':'nogps':undefined} as Node;}),
  ...(back?[{key:'back',title:text('Back at the office','กลับถึงออฟฟิศ'),icon:<Building2 className="h-4 w-4"/>,state:'done',at:last.at,leg:legTo(last.id),manual:last.manualReason?'nogps':undefined} as Node]:[]),
 ];
 return <>
  {trip.reopened&&<section className="rounded-3xl border border-amber-200 bg-amber-50 p-4 shadow-md shadow-slate-200/60">
   <p className="flex items-center gap-2 text-sm font-bold text-amber-900"><AlertTriangle className="h-4 w-4"/>{text('You are fixing this claim','คุณกำลังแก้ไขรายการนี้')}</p>
   <p className="mt-1 text-sm leading-relaxed text-amber-900/80">{text('Fix it, then tap Finish and claim today.','แก้ไขแล้วกด จบทริปและเบิก ภายในวันนี้')}</p>
   <p className="mt-2 text-xs text-amber-900/80">{text('Wrong client or vehicle? Finish anyway and tell accounting.','ลูกค้าหรือพาหนะผิด? ส่งตามเดิมแล้วแจ้งบัญชี')}</p>
  </section>}
  <section className="overflow-hidden rounded-3xl bg-slate-900 text-white shadow-lg shadow-slate-900/20">
   <div className="p-5">
    <p className="flex items-center gap-2 text-xs font-bold tracking-wider text-sky-300 uppercase"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75"/><span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400"/></span>{text('Trip in progress','กำลังเดินทาง')}</p>
    <p className="mt-2 text-4xl font-extrabold tracking-tight">฿{money(trip.total)}</p>
    <p className="mt-1 text-sm text-slate-300">{trip.clients.join(' · ')}</p>
   </div>
   <dl className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 text-center">
    <div className="p-3"><dt className="text-[11px] text-slate-400">{text('Distance','ระยะทาง')}</dt><dd className="font-bold">{money(trip.km)} {text('km','กม.')}</dd></div>
    <div className="p-3"><dt className="text-[11px] text-slate-400">{perKm(trip.mode)?text('Mileage','ค่าระยะทาง'):text('Travel by','เดินทางโดย')}</dt><dd className="font-bold">{perKm(trip.mode)?`฿${money(trip.kmAmount)}`:modeName(trip.mode,text)}</dd></div>
    <div className="p-3"><dt className="text-[11px] text-slate-400">{text('Receipts','ใบเสร็จ')}</dt><dd className="font-bold">฿{money(trip.receiptAmount)}</dd></div>
   </dl>
  </section>

  <section className={card}>
   <h2 className="mb-4 font-bold text-slate-900">{text('Route','เส้นทาง')}</h2>
   <ol>{nodes.map((n,i)=><li key={n.key} className="relative flex gap-3 pb-5 last:pb-0">
    {i<nodes.length-1&&<span className={`absolute top-9 bottom-0 left-[17px] w-0.5 ${nodes[i+1].state==='done'?'bg-sky-500':'bg-slate-200'}`}/>}
    <span className={`relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full ${n.state==='done'?'bg-sky-600 text-white':n.state==='next'?'bg-white text-sky-700 ring-4 ring-sky-200':'bg-slate-100 text-slate-400'}`}>{n.icon}</span>
    <div className="min-w-0 flex-1 pt-1.5">
     {n.leg&&<p className="-mt-1 mb-1 inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">+{money(n.leg.km)} {text('km','กม.')}{perKm(trip.mode)?` · ฿${money(n.leg.amount)}`:''}{n.leg.capped?' · '+text('capped','จำกัด'):''}</p>}
     {n.leg?.via&&<p className="mb-1 truncate text-[11px] text-slate-500">{text('via','ผ่าน')} {n.leg.via}</p>}
     <div className="flex items-baseline justify-between gap-2"><p className={`font-semibold ${n.state==='todo'?'text-slate-400':'text-slate-900'}`}>{n.title}</p>{n.at&&<span className="shrink-0 text-xs text-slate-400">{clock(n.at)}</span>}</div>
     {n.sub&&<p className="truncate text-xs text-slate-500">{n.sub}</p>}
     {n.plan&&!n.leg&&<p className="mt-1 inline-flex max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{money(n.plan.km)} {text('km','กม.')}{n.plan.via?` · ${text('via','ผ่าน')} ${n.plan.via}`:''}</p>}
     {n.manual&&<p className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{n.manual==='far'?text('Far from the pin · accounting will check','ห่างจากหมุด · ฝ่ายบัญชีจะตรวจ'):text('Without GPS · accounting will check','ไม่มี GPS · ฝ่ายบัญชีจะตรวจ')}</p>}
     {n.state==='next'&&n.stopId!=null&&!choice&&<button type="button" onClick={()=>void arrive(n.stopId!)} className={primary+' mt-3 py-3.5'}><MapPin className="h-5 w-5"/>{text("I've arrived",'ถึงแล้ว')}</button>}
     {trip.reopened&&n.state==='next'&&n.stopId!=null&&<button type="button" onClick={()=>setNoGps({action:'arrive',stopId:n.stopId,forgot:true})} className={secondary+' mt-2'}>{text('I was there but forgot to check in','ไปมาแล้วแต่ลืมเช็กอิน')}</button>}
    </div></li>)}</ol>
   {choice&&<div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
    <div><p className="text-sm font-bold text-slate-900">{text('Which way did you drive?','คุณขับทางไหน')}</p><p className="text-xs text-slate-500">{text('We pay the km of the route you pick.','จ่ายตามระยะของเส้นทางที่เลือก')}</p></div>
    <RoutePicker options={choice.options} value={choice.pick} onChange={pick=>setChoice({...choice,pick})} text={text}/>
    <div className="flex gap-2"><button type="button" onClick={()=>void choose()} className="flex-1 rounded-2xl bg-sky-600 py-3 text-sm font-bold text-white">{choice.action==='arrive'?text('Check in','เช็กอิน'):text('Confirm','ยืนยัน')}</button><button type="button" onClick={()=>setChoice(null)} className="rounded-2xl bg-white px-5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">{text('Cancel','ยกเลิก')}</button></div>
   </div>}
   {noGps&&<div ref={helpRef} className="mt-5 space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
    <p className="flex items-center gap-2 text-sm font-bold text-amber-900"><AlertTriangle className="h-4 w-4"/>{noGps.far?text('Not at the map pin?','ไม่ตรงหมุดแผนที่?'):noGps.forgot?text('Forgot to check in?','ลืมเช็กอิน?'):text('Location not working?','หาตำแหน่งไม่ได้?')}</p>
    <p className="text-xs leading-relaxed text-amber-900/80">{noGps.far?text('Say what happened. Accounting checks it.','บอกเหตุผล บัญชีจะตรวจ'):noGps.action==='arrive'?text('No GPS? We use the client address. Accounting checks it.','ไม่มี GPS? ใช้ที่อยู่ลูกค้าแทน บัญชีจะตรวจ'):text('No GPS? We use the office address. Accounting checks it.','ไม่มี GPS? ใช้ที่อยู่ออฟฟิศแทน บัญชีจะตรวจ')}</p>
    <textarea value={reason} maxLength={300} rows={2} onChange={e=>setReason(e.target.value)} aria-label={noGps.forgot||noGps.far?text('What happened?','เกิดอะไรขึ้น'):text('Why is GPS not working?','ทำไม GPS ใช้ไม่ได้')} placeholder={noGps.far?text('e.g. the pin is wrong, or I already left','เช่น หมุดผิด หรือออกมาแล้ว'):noGps.forgot?text('e.g. forgot to tap at 16:30','เช่น ลืมกดตอน 16:30'):text('Why no GPS? e.g. no signal inside','ทำไมไม่มี GPS เช่น ในอาคารไม่มีสัญญาณ')} className={input+' bg-white'}/>
    {noGps.far&&!trip.reopened&&<button type="button" disabled={reason.trim().length<5} onClick={()=>void checkInHere()} className="w-full rounded-2xl bg-amber-600 py-3 text-sm font-bold text-white disabled:bg-slate-300">{text("I'm at the client, check in here",'อยู่ที่ลูกค้าแล้ว เช็กอินตรงนี้')}</button>}
    <div className="flex gap-2"><button type="button" disabled={reason.trim().length<5} onClick={()=>void withoutGps()} className={`flex-1 rounded-2xl py-3 text-sm font-bold ${noGps.far&&!trip.reopened?'bg-white text-amber-800 ring-1 ring-amber-300 disabled:text-slate-400 disabled:ring-slate-200':'bg-amber-600 text-white disabled:bg-slate-300'}`}>{noGps.far?text('I already left the client','ออกจากลูกค้ามาแล้ว'):text('Check in without GPS','เช็กอินโดยไม่ใช้ GPS')}</button><button type="button" onClick={()=>{setNoGps(null);setReason('');}} className="rounded-2xl bg-white px-5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">{text('Cancel','ยกเลิก')}</button></div>
   </div>}
   {!back&&!next&&!adding&&!choice&&<div className="mt-5 grid gap-2 border-t border-slate-100 pt-5">
    <button type="button" onClick={()=>void ret()} className={primary}><Building2 className="h-5 w-5"/>{text("I'm back at the office",'กลับถึงออฟฟิศแล้ว')}</button>
    {trip.reopened&&<button type="button" onClick={()=>setNoGps({action:'return',forgot:true})} className={secondary}>{text('I came back but forgot to tap','กลับมาแล้วแต่ลืมกด')}</button>}
    <button type="button" onClick={()=>setAdding(true)} className={secondary}><Plus className="h-4 w-4"/>{text('Go to another client','ไปหาลูกค้าอีกราย')}</button>
   </div>}
   {adding&&stopChoice&&<div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
    <div><p className="text-sm font-bold text-slate-900">{text('Which way will you drive?','จะขับทางไหน')}</p><p className="text-xs text-slate-500">{text('We pay the km of the route you pick.','จ่ายตามระยะของเส้นทางที่เลือก')}</p></div>
    <RoutePicker options={stopChoice.options} value={stopChoice.pick} onChange={pick=>setStopChoice({...stopChoice,pick})} text={text}/>
    <div className="flex gap-2"><button type="button" onClick={()=>void run(()=>sendStop({...stopChoice.body,route:stopChoice.options[stopChoice.pick]}))} className="flex-1 rounded-2xl bg-sky-600 py-3 text-sm font-bold text-white">{text('Add client','เพิ่มลูกค้า')}</button><button type="button" onClick={()=>setStopChoice(null)} className="rounded-2xl bg-white px-5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">{text('Back','กลับ')}</button></div>
   </div>}
   {adding&&!stopChoice&&<div className="mt-5 space-y-3 rounded-2xl bg-slate-50 p-4">
    <p className="text-sm font-bold text-slate-800">{text('Next client','ลูกค้ารายต่อไป')}</p>
    <ClientPicker text={text} deal={trip.purpose==='deal'} value={client} onChange={setClient} white/>
    {!perKmTrip&&<p className="text-xs text-slate-400">{text('Place is optional','สถานที่ไม่บังคับ')}</p>}
    <PlacePicker text={text} value={place} onChange={setPlace}/>
    <div className="flex gap-2"><button type="button" disabled={!client||(!place&&perKmTrip)} onClick={()=>void addStop()} className="flex-1 rounded-2xl bg-sky-600 py-3 text-sm font-bold text-white disabled:bg-slate-300">{text('Add client','เพิ่มลูกค้า')}</button><button type="button" onClick={()=>setAdding(false)} className="rounded-2xl bg-white px-5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200">{text('Cancel','ยกเลิก')}</button></div>
   </div>}
  </section>

  <section className={card}>
   <div className="mb-3 flex items-baseline justify-between"><h2 className="font-bold text-slate-900">{text('Receipts','ใบเสร็จ')}</h2><span className="text-xs text-slate-500">{text('Tolls, parking, Grab, taxi','ทางด่วน จอดรถ Grab แท็กซี่')}</span></div>
   <div className="mb-3 flex items-start gap-3 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-500 text-white shadow-sm"><Receipt className="h-5 w-5"/></span>
    <span className="min-w-0"><span className="block text-sm font-extrabold text-amber-900">{text('Keep every paper receipt','ห้ามทิ้งใบเสร็จตัวจริง')}</span><span className="block text-xs text-amber-800">{text('Photo here, paper receipt to accounting within 7 days.','ถ่ายรูปที่นี่ ส่งใบจริงให้บัญชีใน 7 วัน')}</span></span>
   </div>
   {trip.mode==='grab'&&<GrabTip text={text}/>}
   <div className="grid grid-cols-3 gap-2">
    {trip.receipts.map(r=><ReceiptTile key={r.id} trip={trip} receipt={r} text={text} run={run}/>)}
    <AddReceipt trip={trip} text={text} run={run}/>
   </div>
  </section>

  <section className="space-y-3 pt-1">
   {arrived&&<button type="button" onClick={onForm} className={secondary}><FileText className="h-4 w-4"/>{text('See the form','ดูใบขอเบิก')}</button>}
   <button type="button" disabled={!arrived} onClick={()=>noReceipt?setZero(true):void run(()=>travelAction('submit',{tripId:trip.id}))} className="flex w-full items-center justify-between rounded-2xl bg-slate-900 px-5 py-4 text-white shadow-lg shadow-slate-900/20 transition active:scale-[.99] disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none">
    <span className="text-left"><span className="block text-[15px] font-bold">{text('Finish and claim','จบทริปและเบิก')}</span><span className="block text-xs opacity-75">{!arrived?text('Check in at a client first','เช็กอินที่ลูกค้าก่อน'):back?text('Sends your claim now','ส่งรายการเบิกทันที'):text('Going home after this? Finish here.','ไม่กลับออฟฟิศ? จบทริปได้เลย')}</span></span>
    <span className="text-xl font-extrabold">฿{money(trip.total)}</span></button>
   {zero&&noReceipt&&<div role="alert" className="space-y-2 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200"><p className="flex items-start gap-2 text-sm font-semibold text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>{trip.mode==='grab'?text('No Grab receipt yet. This claim will be ฿0.','ยังไม่มีใบเสร็จ Grab ยอดเบิกจะเป็น ฿0'):text('No taxi receipt yet. This claim will be ฿0.','ยังไม่มีใบเสร็จแท็กซี่ ยอดเบิกจะเป็น ฿0')}</p>
    <div className="flex gap-2"><button type="button" onClick={()=>setZero(false)} className="flex-1 rounded-xl bg-amber-600 py-3 text-sm font-bold text-white">{text('Add a receipt','เพิ่มใบเสร็จ')}</button><button type="button" onClick={()=>void run(()=>travelAction('submit',{tripId:trip.id}))} className="rounded-xl bg-white px-4 text-sm font-semibold text-slate-700">{text('Send ฿0','ส่ง ฿0')}</button></div></div>}
   {confirmCancel?<div className="flex gap-2 rounded-2xl bg-rose-50 p-2"><button type="button" onClick={()=>void run(()=>travelAction('cancel',{tripId:trip.id}))} className="flex-1 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white">{text('Yes, cancel this trip','ยืนยันยกเลิกทริป')}</button><button type="button" onClick={()=>setConfirmCancel(false)} className="rounded-xl bg-white px-5 text-sm font-semibold text-slate-700">{text('Keep','ไม่ยกเลิก')}</button></div>
    :<button type="button" onClick={()=>setConfirmCancel(true)} className="w-full py-2 text-sm font-semibold text-slate-400">{text('Cancel this trip','ยกเลิกทริปนี้')}</button>}
  </section>
 </>;
}

function RoutePicker({options,value,onChange,text}:{options:RouteOption[];value:number;onChange:(i:number)=>void;text:T}){
 const map=mapsReady()&&options.some(o=>o.line);
 return <div className="space-y-2">{map&&<Suspense fallback={<div className="h-56 animate-pulse rounded-2xl bg-slate-100"/>}><RouteMap lines={options.map(o=>o.line)} value={value} onChange={onChange}/></Suspense>}
 <div className="grid gap-2" role="radiogroup">{options.map((o,i)=><button key={o.sig} type="button" role="radio" aria-checked={value===i} onClick={()=>onChange(i)} className={`flex items-center gap-3 rounded-2xl p-3 text-left ring-1 transition ${value===i?'bg-sky-50 ring-2 ring-sky-500':'bg-white ring-slate-200'}`}>
  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${value===i?'border-sky-600 bg-sky-600 text-white':'border-slate-300'}`}>{value===i&&<Check className="h-3 w-3"/>}</span>
  <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{money(o.km)} {text('km','กม.')}</span>{o.via&&<span className="block truncate text-xs text-slate-500">{text('via','ผ่าน')} {o.via}</span>}</span>
  {o.shortest&&<span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{text('Shortest','สั้นสุด')}</span>}
 </button>)}</div></div>;
}

type PastStop={client:ClientChoice;place:Place|null};
function PastForm({state,text,run,onClose}:{state:TravelState;text:T;run:Run;onClose:()=>void}){
 const range=state.backdate!;
 const [date,setDate]=useState(range.to),[purpose,setPurpose]=useState<'deal'|'care'>('deal'),[mode,setMode]=useState<TravelMode>('car'),[note,setNote]=useState('');
 const [stops,setStops]=useState<PastStop[]>([]),[client,setClient]=useState<ClientChoice|null>(null),[place,setPlace]=useState<Place|null>(null),[pick,setPick]=useState(0);
 const [roads,setRoads]=useState<{body:Record<string,unknown>;names:string[];legs:RouteOption[][];picks:number[]}|null>(null);
 const needPlace=perKm(mode);
 const ready=!!client&&(!!place||!needPlace);
 const all:PastStop[]=[...stops,...(ready?[{client:client!,place}]:[])];
 const half=!ready&&(!!client||!!place)&&stops.length>0;
 const dateOk=!!date&&date>=range.from&&date<=range.to;
 const missing=!dateOk?text('Choose the trip date','เลือกวันที่เดินทาง'):half?(client?text('Add the place for this client','ใส่สถานที่ของลูกค้ารายนี้'):text('Choose the client for this place','เลือกลูกค้าของสถานที่นี้')):!all.length?(needPlace?text('Choose the client and place','เลือกลูกค้าและสถานที่'):text('Choose the client','เลือกลูกค้า')):needPlace&&all.some(x=>!x.place)?text('Add the place for each client','ใส่สถานที่ของลูกค้าทุกราย'):note.trim().length<5?text('Say why it is late','บอกเหตุผลที่เบิกย้อนหลัง'):'';
 const addMore=()=>{if(client&&(place||!needPlace)){setStops(x=>[...x,{client,place}]);setClient(null);setPlace(null);setPick(n=>n+1);}};
 const send=()=>run(async()=>{
  const list=[];
  for(const x of all)list.push({clientName:x.client.name,dealRef:purpose==='deal'?await quoteFor(x.client):'',...(x.place?{destLat:x.place.lat,destLng:x.place.lng,destLabel:x.place.label}:{})});
  const body={date,purpose,mode,note:note.trim(),stops:list};
  const s=await travelAction('backdate',body);
  if(s.routeChoice?.legs?.length){const names=[text('Office','ออฟฟิศ'),...list.map(x=>x.clientName),text('Office','ออฟฟิศ')];setRoads({body,names,legs:s.routeChoice.legs.map(l=>l.options),picks:s.routeChoice.legs.map(()=>0)});}
  return s;
 });
 const saveRoads=()=>run(async()=>{const r=roads!;const s=await travelAction('backdate',{...r.body,routes:r.legs.map((l,i)=>l[r.picks[i]])});if(s.routeChoice?.legs?.length)setRoads({...r,legs:s.routeChoice.legs.map(l=>l.options),picks:s.routeChoice.legs.map(()=>0)});return s;});
 if(roads)return <section className={card+' space-y-5'}>
  <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-100 text-sky-700"><Navigation className="h-5 w-5"/></span><div className="flex-1"><h2 className="text-lg font-bold text-slate-900">{text('Which way did you drive?','คุณขับทางไหน')}</h2><p className="text-xs text-slate-500">{text('We pay the km of the route you pick.','จ่ายตามระยะของเส้นทางที่เลือก')}</p></div>
   <button type="button" onClick={()=>setRoads(null)} aria-label={text('Back','กลับ')} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600"><ArrowLeft className="h-4 w-4"/></button></div>
  {roads.legs.map((l,i)=><div key={i} className="space-y-2"><p className="truncate text-[13px] font-semibold text-slate-500">{roads.names[i]} → {roads.names[i+1]}</p>
   <RoutePicker options={l} value={roads.picks[i]} onChange={n=>setRoads({...roads,picks:roads.picks.map((x,j)=>j===i?n:x)})} text={text}/></div>)}
  <button type="button" onClick={()=>void saveRoads()} className={primary}>{text('Next: add evidence','ต่อไป: แนบหลักฐาน')}<ChevronRight className="h-5 w-5"/></button>
 </section>;
 return <section className={card+' space-y-6'}>
  <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700"><History className="h-5 w-5"/></span><div className="flex-1"><h2 className="text-lg font-bold text-slate-900">{text('Past trip','เบิกย้อนหลัง')}</h2><p className="text-xs text-slate-500">{text('For a day you forgot. Accounting checks it.','สำหรับวันที่ลืมเบิก บัญชีจะตรวจ')}</p></div>
   <button type="button" onClick={onClose} aria-label={text('Close','ปิด')} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600"><X className="h-4 w-4"/></button></div>
  <div><label className={label} htmlFor="past-date">{text('Trip date','วันที่เดินทาง')}</label>
   <div className="relative"><CalendarDays className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-400"/><input id="past-date" type="date" value={date} min={range.from} max={range.to} onChange={e=>setDate(e.target.value)} className={input+' pl-10'}/></div>
   <p className="mt-1.5 text-xs text-slate-400">{text('Last 30 days, not today.','ภายใน 30 วัน ไม่รวมวันนี้')}</p></div>
  <div><span className={label}>{text('Purpose','วัตถุประสงค์')}</span><Segmented<'deal'|'care'> value={purpose} onChange={p=>{setPurpose(p);setStops([]);setClient(null);setPick(n=>n+1);}} options={[['deal',text('Close a deal','ปิดดีล')],['care',text('Customer care','ดูแลลูกค้า')]]}/></div>
  <div className="space-y-3"><span className={label}>{text('Clients you visited','ลูกค้าที่ไปพบ')}</span>
   {stops.map((x,i)=><div key={i} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-600 text-xs font-bold text-white">{i+1}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{x.client.name}</span><span className="block truncate text-xs text-slate-500">{x.place?.label??text('No place','ไม่มีสถานที่')}</span></span><button type="button" onClick={()=>setStops(l=>l.filter((_,j)=>j!==i))} aria-label={text('Remove','ลบ')} className="rounded-full p-1.5 text-slate-400"><X className="h-4 w-4"/></button></div>)}
   {stops.length+1<=10&&<div className="space-y-2.5">
    {stops.length>0&&<p className="text-xs font-semibold text-slate-500">{text(`Client ${stops.length+1}`,`ลูกค้ารายที่ ${stops.length+1}`)}</p>}
    <ClientPicker key={`${purpose}-${pick}`} text={text} deal={purpose==='deal'} value={client} onChange={setClient}/>
    {!needPlace&&<p className="text-xs text-slate-400">{text('Place is optional','สถานที่ไม่บังคับ')}</p>}
    <PlacePicker key={`p-${pick}`} text={text} value={place} onChange={setPlace}/>
    {client&&(place||!needPlace)&&stops.length+1<10&&<button type="button" onClick={addMore} className={secondary}><Plus className="h-4 w-4"/>{text('Add another client','เพิ่มลูกค้าอีกราย')}</button>}
   </div>}
  </div>
  <div><span className={label}>{text('Travel by','เดินทางโดย')}</span><Tiles<TravelMode> value={mode} onChange={setMode} options={modeTiles(state,text)}/>
   {perKm(mode)&&<p className="mt-2 text-xs text-slate-500">{text('Km by road: office → clients → office.','คิดระยะตามถนน: ออฟฟิศ → ลูกค้า → ออฟฟิศ')}</p>}</div>
  <div><label className={label} htmlFor="past-note">{text('Why claim late?','ทำไมเบิกย้อนหลัง')}</label>
   <textarea id="past-note" value={note} maxLength={1000} rows={3} onChange={e=>setNote(e.target.value)} placeholder={text('e.g. phone battery died. Paste any details here.','เช่น แบตมือถือหมด วางรายละเอียดได้ที่นี่')} className={input}/></div>
  <div className="space-y-2"><button type="button" disabled={!!missing} onClick={()=>void send()} className={primary}>{text('Next: add evidence','ต่อไป: แนบหลักฐาน')}<ChevronRight className="h-5 w-5"/></button>
   {missing&&<p className="text-center text-xs text-slate-400">{missing}</p>}</div>
 </section>;
}

function EvidenceTile({trip,file,text,run}:{trip:TripDetail;file:{id:string;mime:string};text:T;run:Run}){
 const [confirm,setConfirm]=useState(false);
 return <div className="relative">
  <Shot id={file.id} mime={file.mime} className="block aspect-[3/4] overflow-hidden rounded-2xl ring-1 ring-slate-200"/>
  {confirm?<div className="absolute inset-x-1 bottom-1 flex gap-1"><button type="button" onClick={()=>void run(()=>travelAction('evidence-remove',{tripId:trip.id,evidenceId:file.id}))} className="flex-1 rounded-lg bg-rose-600 py-1.5 text-[11px] font-bold text-white">{text('Remove','ลบ')}</button><button type="button" onClick={()=>setConfirm(false)} className="rounded-lg bg-white px-2 text-[11px] font-semibold text-slate-600">{text('Keep','เก็บ')}</button></div>
   :<button type="button" onClick={()=>setConfirm(true)} aria-label={text('Remove','ลบ')} className="absolute top-1.5 right-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/90 text-slate-600 shadow-sm"><Trash2 className="h-3.5 w-3.5"/></button>}
 </div>;
}

function PastTrip({trip,text,run,language}:{trip:TripDetail;text:T;run:Run;language:string}){
 const ref=useRef<HTMLInputElement>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmCancel,setConfirmCancel]=useState(false);
 const [zero,setZero]=useState(false);
 const noReceipt=!perKm(trip.mode)&&trip.receipts.length===0;
 const evidence=trip.evidence??[];
 const add=async(f:File|undefined)=>{if(!f)return;setError('');setBusy(true);try{const p=await prepareFile(f);if(p.preview)URL.revokeObjectURL(p.preview);await run(()=>travelAction('evidence-add',{tripId:trip.id,mime:p.mime,content:p.content}));}catch(e){setError((e as Error).message);}finally{setBusy(false);if(ref.current)ref.current.value='';}};
 const legTo=(kind:string,stopId?:number)=>{const p=trip.points.find(x=>x.kind===kind&&(stopId==null||x.stopId===stopId));return p?trip.legs.find(l=>l.to===p.id):undefined;};
 const rows=[...trip.stops.map(s=>({key:`s${s.id}`,title:s.clientName,sub:s.label,leg:legTo('arrive',s.id)})),{key:'back',title:text('Office','ออฟฟิศ'),sub:'',leg:legTo('return_office')}];
 return <>
  {trip.reopened&&<p className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900"><AlertTriangle className="h-4 w-4"/>{text('You are fixing this claim','คุณกำลังแก้ไขรายการนี้')}</p>}
  <section className="overflow-hidden rounded-3xl bg-slate-900 text-white shadow-lg shadow-slate-900/20">
   <div className="p-5">
    <p className="flex items-center gap-2 text-xs font-bold tracking-wider text-amber-300 uppercase"><History className="h-3.5 w-3.5"/>{text('Past trip','เบิกย้อนหลัง')} · {tripDate(trip.date,language)}</p>
    <p className="mt-2 text-4xl font-extrabold tracking-tight">฿{money(trip.total)}</p>
    <p className="mt-1 text-sm text-slate-300">{trip.clients.join(' · ')}</p>
   </div>
   <dl className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10 text-center">
    <div className="p-3"><dt className="text-[11px] text-slate-400">{text('Distance','ระยะทาง')}</dt><dd className="font-bold">{money(trip.km)} {text('km','กม.')}</dd></div>
    <div className="p-3"><dt className="text-[11px] text-slate-400">{perKm(trip.mode)?text('Mileage','ค่าระยะทาง'):text('Travel by','เดินทางโดย')}</dt><dd className="font-bold">{perKm(trip.mode)?`฿${money(trip.kmAmount)}`:modeName(trip.mode,text)}</dd></div>
    <div className="p-3"><dt className="text-[11px] text-slate-400">{text('Receipts','ใบเสร็จ')}</dt><dd className="font-bold">฿{money(trip.receiptAmount)}</dd></div>
   </dl>
  </section>

  <section className={card+' space-y-4'}>
   <div><h2 className="font-bold text-slate-900">{text('Route','เส้นทาง')}</h2><p className="text-xs text-slate-500">{text('By road from the office','ตามถนนจากออฟฟิศ')}</p></div>
   <ol className="space-y-2">{rows.map(r=><li key={r.key} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sky-600 text-white">{r.key==='back'?<Building2 className="h-4 w-4"/>:<MapPin className="h-4 w-4"/>}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{r.title}</span>{r.sub&&<span className="block truncate text-xs text-slate-500">{r.sub}</span>}</span>{r.leg&&<span className="shrink-0 text-right text-xs font-semibold text-sky-700">+{money(r.leg.km)} {text('km','กม.')}{r.leg.via&&<span className="block max-w-28 truncate font-normal text-slate-500">{text('via','ผ่าน')} {r.leg.via}</span>}</span>}</li>)}</ol>
   {trip.lateNote&&<div className="rounded-2xl bg-amber-50 p-3"><p className="text-xs font-bold text-amber-900">{text('Why late','เหตุผลที่เบิกย้อนหลัง')}</p><p className="mt-1 text-sm whitespace-pre-wrap text-amber-900/90">{trip.lateNote}</p></div>}
  </section>

  <section className={card}>
   <div className="mb-3 flex items-baseline justify-between"><h2 className="font-bold text-slate-900">{text('Receipts','ใบเสร็จ')}</h2><span className="text-xs text-slate-500">{text('Tolls, parking, Grab, taxi','ทางด่วน จอดรถ Grab แท็กซี่')}</span></div>
   {trip.mode==='grab'&&<GrabTip text={text}/>}
   <div className="grid grid-cols-3 gap-2">
    {trip.receipts.map(r=><ReceiptTile key={r.id} trip={trip} receipt={r} text={text} run={run}/>)}
    <AddReceipt trip={trip} text={text} run={run}/>
   </div>
  </section>

  <section className={card}>
   <div className="mb-3"><h2 className="font-bold text-slate-900">{text('Other evidence','หลักฐานอื่น')}</h2><p className="text-xs text-slate-500">{text('Screenshots, maps, chats. Up to 5.','แคปหน้าจอ แผนที่ แชท ไม่เกิน 5 รูป')}</p></div>
   <input ref={ref} type="file" accept="image/*,application/pdf" className="hidden" onChange={e=>void add(e.target.files?.[0])}/>
   <div className="grid grid-cols-3 gap-2">
    {evidence.map(f=><EvidenceTile key={f.id} trip={trip} file={f} text={text} run={run}/>)}
    {evidence.length<5&&<button type="button" disabled={busy} onClick={()=>ref.current?.click()} className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/60 text-amber-700 disabled:opacity-50">{busy?<Loader2 className="h-5 w-5 animate-spin"/>:<Paperclip className="h-5 w-5"/>}<span className="text-xs font-bold">{text('Add file','เพิ่มไฟล์')}</span></button>}
   </div>
   {error&&<p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorText(error,text)}</p>}
  </section>

  <section className="space-y-3 pt-1">
   <button type="button" onClick={()=>noReceipt?setZero(true):void run(()=>travelAction('submit',{tripId:trip.id}))} className="flex w-full items-center justify-between rounded-2xl bg-slate-900 px-5 py-4 text-white shadow-lg shadow-slate-900/20 transition active:scale-[.99]">
    <span className="text-left"><span className="block text-[15px] font-bold">{text('Send for review','ส่งให้บัญชีตรวจ')}</span><span className="block text-xs opacity-75">{text('Accounting checks it before paying.','บัญชีตรวจก่อนจ่าย')}</span></span>
    <span className="text-xl font-extrabold">฿{money(trip.total)}</span></button>
   {zero&&noReceipt&&<div role="alert" className="space-y-2 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-200"><p className="flex items-start gap-2 text-sm font-semibold text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/>{trip.mode==='grab'?text('No Grab receipt yet. This claim will be ฿0.','ยังไม่มีใบเสร็จ Grab ยอดเบิกจะเป็น ฿0'):text('No taxi receipt yet. This claim will be ฿0.','ยังไม่มีใบเสร็จแท็กซี่ ยอดเบิกจะเป็น ฿0')}</p>
    <div className="flex gap-2"><button type="button" onClick={()=>setZero(false)} className="flex-1 rounded-xl bg-amber-600 py-3 text-sm font-bold text-white">{text('Add a receipt','เพิ่มใบเสร็จ')}</button><button type="button" onClick={()=>void run(()=>travelAction('submit',{tripId:trip.id}))} className="rounded-xl bg-white px-4 text-sm font-semibold text-slate-700">{text('Send ฿0','ส่ง ฿0')}</button></div></div>}
   <p className="text-center text-xs text-slate-400">{text('Not sent by 7:00 tomorrow? It goes as it is.','ถ้าไม่ส่งภายใน 7 โมงพรุ่งนี้ ระบบจะส่งให้ตามนี้')}</p>
   {confirmCancel?<div className="flex gap-2 rounded-2xl bg-rose-50 p-2"><button type="button" onClick={()=>void run(()=>travelAction('cancel',{tripId:trip.id}))} className="flex-1 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white">{text('Yes, cancel it','ยืนยันยกเลิก')}</button><button type="button" onClick={()=>setConfirmCancel(false)} className="rounded-xl bg-white px-5 text-sm font-semibold text-slate-700">{text('Keep','ไม่ยกเลิก')}</button></div>
    :<button type="button" onClick={()=>setConfirmCancel(true)} className="w-full py-2 text-sm font-semibold text-slate-400">{text('Cancel this claim','ยกเลิกรายการนี้')}</button>}
  </section>
 </>;
}

function Guide({state,text,onClose}:{state:TravelState|null;text:T;onClose:()=>void}){
 const rate=money(Number(state?.settings.rate??7)),radius=state?.settings.radius??200,cutoff=state?.settings.homeCutoff??'10:00';
 const steps:[React.ReactNode,string,string][]=[
  [<Navigation key="s" className="h-4 w-4"/>,text('Start the trip','เริ่มทริป'),text(`Pick the client and how you travel, then Start trip. From home: before ${cutoff}.`,`เลือกลูกค้าและวิธีเดินทาง แล้วกด เริ่มทริป เริ่มจากบ้านได้ก่อน ${cutoff} น.`)],
  [<MapPin key="a" className="h-4 w-4"/>,text('Check in at the client',"เช็กอินที่ลูกค้า"),text("When you get there, tap I've arrived. You must be within 1 km of the client.",'เมื่อถึงแล้วกด ถึงแล้ว ต้องอยู่ห่างลูกค้าไม่เกิน 1 กม.')],
  [<Receipt key="r" className="h-4 w-4"/>,text('Add receipts','เพิ่มใบเสร็จ'),text('Photo or pick from Photos: tolls, parking, Grab, taxi. Check the amount.','ถ่ายหรือเลือกรูป: ทางด่วน จอดรถ Grab แท็กซี่ แล้วเช็กยอด')],
  [<Building2 key="b" className="h-4 w-4"/>,text('Come back','กลับออฟฟิศ'),text(`Back at the office (within ${radius} m), or go to another client.`,`กลับถึงออฟฟิศ (ไม่เกิน ${radius} ม.) หรือไปลูกค้าอีกที่`)],
  [<CheckCircle2 key="c" className="h-4 w-4"/>,text('Finish and claim','จบทริปและเบิก'),text('Finish and claim. Paper receipts within 7 days.','จบทริปและเบิก ส่งใบจริงใน 7 วัน')],
 ];
 const bike=state?.settings.motorcycleRate?money(Number(state.settings.motorcycleRate)):'';
 const rules=[text(`Own car: ฿${rate} per km by road.${bike?` Motorcycle: ฿${bike} per km.`:''} Grab, taxi, tolls and parking: by receipt.`,`รถส่วนตัว: กม.ละ ${rate} บาท ตามระยะทางถนน${bike?` มอเตอร์ไซค์: กม.ละ ${bike} บาท`:''} Grab แท็กซี่ ทางด่วน และที่จอดรถ: เบิกตามใบเสร็จ`),text('No GPS? Check in without it and say why.','ไม่มี GPS? เช็กอินได้ แค่บอกเหตุผล'),text('Made a mistake? Edit it under Recent claims.','ส่งผิด? แก้ได้ในรายการเบิกล่าสุด'),...(state?.backdate?.allowed?[text('Forgot a trip? Claim it within 30 days.','ลืมเบิก? เบิกย้อนหลังได้ภายใน 30 วัน')]:[]),text('Unusual trips are checked before payment.','ทริปผิดปกติจะถูกตรวจก่อนจ่าย'),text('A trip left open closes by itself at midnight.','ทริปที่ไม่ได้ปิด ระบบจะปิดเองตอนเที่ยงคืน'),text('We’ll tell you in LINE when it’s done.','แจ้งผลทาง LINE')];
 return <div role="dialog" aria-modal="true" aria-label={text('How travel claims work','วิธีเบิกค่าเดินทาง')} className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-[2px] sm:items-center" onClick={onClose}>
  <div className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-white p-5 pb-8 shadow-2xl sm:rounded-[2rem]" onClick={e=>e.stopPropagation()}>
   <div className="mb-4 flex items-start justify-between gap-3"><div><p className="text-xs font-semibold text-sky-700">{text('Travel claims','เบิกค่าเดินทาง')}</p><h2 className="text-xl font-extrabold text-slate-900">{text('How it works','วิธีใช้')}</h2></div><button type="button" onClick={onClose} aria-label={text('Close','ปิด')} className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600"><X className="h-4 w-4"/></button></div>
   <ol>{steps.map(([icon,title,body],i)=><li key={title} className="relative flex gap-3 pb-4 last:pb-0">{i<steps.length-1&&<span className="absolute top-9 bottom-0 left-[17px] w-0.5 bg-sky-100"/>}<span className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-linear-to-br/srgb from-sky-500 to-indigo-600 text-white">{icon}</span><div className="pt-1"><p className="font-bold text-slate-900">{i+1}. {title}</p><p className="text-sm leading-relaxed text-slate-600">{body}</p></div></li>)}</ol>
   <div className="mt-5 rounded-2xl bg-slate-50 p-4"><p className="mb-2 text-sm font-bold text-slate-900">{text('Good to know','ควรรู้')}</p><ul className="space-y-1.5">{rules.map(x=><li key={x} className="flex gap-2 text-sm text-slate-600"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"/>{x}</li>)}</ul></div>
   <button type="button" onClick={onClose} className="mt-5 w-full rounded-2xl bg-slate-900 py-3.5 text-sm font-bold text-white">{text('Got it','เข้าใจแล้ว')}</button>
  </div>
 </div>;
}

function PayeeForm({state,text,run,onDone}:{state:TravelState;text:T;run:Run;onDone?:()=>void}){
 const p=state.payee;
 const [v,setV]=useState({nameTh:p?.nameTh??'',nameEn:p?.nameEn??'',position:p?.position??'',idNo:p?.idNo??'',bank:KBANK,account:p?.account??''});
 const set=(k:keyof typeof v)=>(e:{target:{value:string}})=>setV(x=>({...x,[k]:e.target.value}));
 const idOk=v.idNo.replace(/\D/g,'').length===13,acctOk=/^\d{10}$/.test(v.account.replace(/\D/g,''));
 const missing=[v.nameTh.trim().length<2&&text('Thai name','ชื่อภาษาไทย'),v.nameEn.trim().length<2&&text('English name','ชื่อภาษาอังกฤษ'),v.position.trim().length<2&&text('position','ตำแหน่ง'),!idOk&&text('ID card number','เลขบัตรประชาชน'),!acctOk&&text('account number','เลขที่บัญชี')].filter(Boolean) as string[];
 const ok=missing.length===0;
 return <section className={card+' space-y-4'}>
  <div className="flex items-start gap-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-50 text-sky-600"><Landmark className="h-5 w-5"/></span><div><h2 className="font-bold text-slate-900">{text('Your payment details','ข้อมูลสำหรับรับเงิน')}</h2><p className="text-sm text-slate-500">{text('Fill in once, for your payment.','กรอกครั้งเดียว ใช้โอนเงินให้คุณ')}</p></div></div>
  <label className="block"><span className={label}>{text('Full name in Thai','ชื่อ-นามสกุล (ภาษาไทย)')}</span><input className={input} value={v.nameTh} onChange={set('nameTh')} autoComplete="name"/></label>
  <label className="block"><span className={label}>{text('Full name in English','ชื่อ-นามสกุล (ภาษาอังกฤษ)')}</span><input className={input} value={v.nameEn} onChange={set('nameEn')}/></label>
  <label className="block"><span className={label}>{text('Position','ตำแหน่ง')}</span><input className={input} value={v.position} onChange={set('position')} placeholder={text('e.g. Sales Executive','เช่น Sales Executive')}/></label>
  <label className="block"><span className={label}>{text('ID card number (13 digits)','เลขบัตรประชาชน (13 หลัก)')}</span><input className={input} value={v.idNo} onChange={set('idNo')} inputMode="numeric" maxLength={17}/>{v.idNo&&!idOk&&<span className="mt-1 block text-xs text-rose-600">{text('Needs 13 digits.','ต้องมี 13 หลัก')}</span>}</label>
  <div><span className={label}>{text('Bank','ธนาคาร')}</span><div className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#138f2d] text-sm font-extrabold text-white">K</span><div><p className="font-bold text-emerald-900">{text('Kasikorn Bank (KBank)','ธนาคารกสิกรไทย')}</p><p className="text-xs text-emerald-800">{text('Transfers go to KBank accounts only.','โอนเข้าบัญชีกสิกรไทยเท่านั้น')}</p></div></div></div>
  <label className="block"><span className={label}>{text('KBank account number (10 digits)','เลขที่บัญชีกสิกรไทย (10 หลัก)')}</span><input className={input} value={v.account} onChange={set('account')} inputMode="numeric" maxLength={13}/>{v.account&&!acctOk&&<span className="mt-1 block text-xs text-rose-600">{text('KBank account numbers have 10 digits.','เลขบัญชีกสิกรไทยมี 10 หลัก')}</span>}{acctOk&&<span className="mt-1 block text-xs text-emerald-700">{accountText(v.account)}</span>}</label>
  <p className="flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs text-slate-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"/>{text('Only you, HR and accounting can see these details.','เฉพาะคุณ HR และฝ่ายบัญชีเท่านั้นที่เห็นข้อมูลนี้')}</p>
  <button type="button" disabled={!ok} className={primary} onClick={()=>void run(async()=>{const s=await travelAction('payee-save',v);onDone?.();return s;})}><Check className="h-5 w-5"/>{text('Save','บันทึก')}</button>
  {!ok&&<p className="-mt-2 text-center text-xs text-slate-500">{text('Still needed: ','ยังขาด: ')}{missing.join(', ')}</p>}
  {onDone&&<button type="button" className={secondary} onClick={onDone}>{text('Cancel','ยกเลิก')}</button>}
 </section>;
}

export default function TravelClaims(){
 const navigate=useNavigate();
 const {language}=useLanguage();const th=language==='th';
 const text:T=useCallback((en,thai)=>th?thai:en,[th]);
 const [state,setState]=useState<TravelState|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[loadError,setLoadError]=useState(''),[done,setDone]=useState<TripSummary|null>(null),[guide,setGuide]=useState(false),[editPayee,setEditPayee]=useState(false),[past,setPast]=useState(false);
 const [params,setParams]=useSearchParams();
 const fixId=Number(params.get('fix'))||0;
 const setFix=(tripId:number)=>setParams(tripId?{fix:String(tripId)}:{},{replace:true});
 const formId=Number(params.get('form'))||0;
 const setForm=(tripId:number)=>setParams(tripId?{form:String(tripId)}:{},{replace:true});
 const fixing=fixId?state?.recent.find(t=>t.id===fixId):undefined;
 const closeGuide=()=>{setGuide(false);try{localStorage.setItem('tbs_travel_guide_seen','1');}catch{setGuide(false);}};
 useEffect(()=>{if(!state?.eligible||state.trip||state.recent.length)return;let seen=false;try{seen=localStorage.getItem('tbs_travel_guide_seen')==='1';}catch{seen=true;}if(!seen)setGuide(true);},[state]);
 useEffect(()=>{let active=true;loadTravel().then(s=>{setMapKey(s.settings?.mapKey);if(active)setState(s);}).catch(e=>{if(active)setLoadError((e as Error).message);});return()=>{active=false;};},[]);
 const run=useCallback(async(fn:()=>Promise<TravelState>)=>{
  setBusy(true);setError('');
  try{const s=await fn();setState(s);if(s.submitted)setDone(s.submitted);}
  catch(e){const err=e as TravelError;if(err.state)setState(err.state);if(!err.distanceM){setError(errorText(err.message,text));return;}const m=Math.round(err.distanceM),far=m>=1000,client=/client/i.test(err.message);setError(text(`${client?'You are not at the client yet.':'You are not at the office yet.'} (${far?`${money(Math.round(m/100)/10)} km`:`${m} m`} away)`,`${client?'ยังไม่ถึงที่ลูกค้า':'ยังไม่ถึงออฟฟิศ'} (ห่าง ${far?`${money(Math.round(m/100)/10)} กม.`:`${m} ม.`})`));}
  finally{setBusy(false);}
 },[text]);
 useEffect(()=>{if(state?.trip)setPast(false);},[state?.trip]);
 const month=useMemo(()=>monthSummary(state?.recent??[]),[state]);
 const toFix=(state?.recent??[]).filter(t=>t.canFix&&(t.status==='rejected'||(t.status==='flagged'&&t.flags.includes('no_checkin'))));
 const openFix=(tripId:number)=>{setFix(tripId);window.scrollTo({top:0,behavior:'smooth'});};
 const day=(d:string)=>new Date(d+'T12:00:00+07:00');
 return <main className="min-h-dvh bg-slate-50 pb-12">
  <header className="relative overflow-hidden rounded-b-[2rem] bg-linear-to-br/srgb from-sky-500 via-sky-600 to-indigo-600 px-5 pt-6 pb-20 text-white">
   <span className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-white/10"/><span className="pointer-events-none absolute bottom-0 -left-10 h-32 w-32 rounded-full bg-white/5"/>
   <div className="relative md:mx-auto md:max-w-2xl">
    <div className="mb-5 flex items-center justify-between gap-2"><button type="button" onClick={()=>navigate('/')} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pr-3.5 pl-2.5 text-sm font-semibold backdrop-blur-sm"><ArrowLeft className="h-4 w-4"/>{text('Back','กลับ')}</button><button type="button" onClick={()=>setGuide(true)} className="inline-flex items-center gap-1.5 rounded-full bg-white/15 py-1.5 pr-3.5 pl-3 text-sm font-semibold backdrop-blur-sm"><BookOpen className="h-4 w-4"/>{text('How it works','วิธีใช้')}</button></div>
    <p className="text-sm font-medium text-sky-100">{text('Travel claims','เบิกค่าเดินทาง')}</p>
    <h1 className="text-[28px] leading-tight font-extrabold">{text('Client visits','ไปพบลูกค้า')}</h1>
    <div className="mt-4 grid grid-cols-3 gap-2">
     {[[text('This month','เดือนนี้'),`฿${money(month.total)}`],[text('Trips','ทริป'),String(month.trips)],[text('Paper due','ใบเสร็จค้างส่ง'),String(month.paper)]].map(([k,v])=><div key={k} className="rounded-2xl bg-white/15 px-3 py-2.5 backdrop-blur-sm"><p className="text-[11px] font-medium text-sky-100">{k}</p><p className="truncate text-lg font-extrabold">{state?v:'–'}</p></div>)}
    </div>
   </div>
  </header>
  {formId>0&&state&&<Suspense fallback={null}><ReimbursementForm key={formId} month="" userId="" ownTrip={formId} onClose={()=>setForm(0)} action={!state.trip&&state.recent.find(t=>t.id===formId)?.canFix?<button type="button" onClick={()=>setFix(formId)} className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-900">{text('Edit or add evidence','แก้ไขหรือเพิ่มหลักฐาน')}</button>:undefined}/></Suspense>}
  {guide&&createPortal(<Guide state={state} text={text} onClose={closeGuide}/>,document.body)}
  <div className="relative -mt-12 space-y-4 px-4 md:mx-auto md:max-w-2xl">
   {state===null&&!loadError&&<div className={card+' flex items-center gap-3 text-slate-500'}><Loader2 className="h-5 w-5 animate-spin text-sky-600"/>{text('Loading…','กำลังโหลด…')}</div>}
   {loadError&&!state&&<p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 shadow-md shadow-slate-200/60">{errorText(loadError,text)}</p>}
   {error&&createPortal(<div role="alert" className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[70] mx-auto flex max-w-lg items-start gap-3 rounded-2xl bg-rose-600 p-4 text-sm font-semibold text-white shadow-2xl"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0"/><span className="min-w-0 flex-1">{error}</span><button type="button" onClick={()=>setError('')} aria-label={text('Close','ปิด')} className="-m-2 shrink-0 p-2"><X className="h-4 w-4"/></button></div>,document.body)}
   {busy&&<div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/10 backdrop-blur-[2px]"><div className="flex items-center gap-3 rounded-2xl bg-white px-5 py-4 text-sm font-semibold text-slate-700 shadow-xl"><Loader2 className="h-5 w-5 animate-spin text-sky-600"/>{text('One moment…','สักครู่…')}</div></div>}
   {done&&<section className="overflow-hidden rounded-3xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/25">
    <div className="flex items-center gap-4 p-5"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/20"><CheckCircle2 className="h-7 w-7"/></span><div><p className="text-xs font-semibold text-emerald-100">{text('Claim sent','ส่งเบิกแล้ว')}</p><p className="text-3xl font-extrabold">฿{money(done.total)}</p></div></div>
    <p className="border-t border-white/15 bg-emerald-700/40 px-5 py-3 text-sm">{done.status==='flagged'?text('Accounting will check this trip first.','ฝ่ายบัญชีจะตรวจทริปนี้ก่อน'):text('Accounting will receive it tomorrow morning.','บัญชีจะได้รับพรุ่งนี้เช้า')}{done.originalsWaiting>0?' '+text('Hand paper receipts to accounting within 7 days.','ส่งใบเสร็จตัวจริงให้บัญชีภายใน 7 วัน'):''}</p>
   </section>}
   {state&&!state.eligible&&<div className={card+' text-center'}><Car className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-2 text-sm text-slate-600">{text('Travel claims are not open for your team yet.','ยังไม่เปิดให้ทีมของคุณเบิกค่าเดินทาง')}</p></div>}
   {state?.eligible&&!state.trip&&!fixId&&toFix.length>0&&<section className="rounded-3xl border border-amber-200 bg-amber-50 p-4 shadow-md shadow-slate-200/60">
    <h2 className="flex items-center gap-2 font-bold text-amber-900"><AlertTriangle className="h-4 w-4"/>{text('Fix before it is paid','แก้ไขก่อนจ่ายเงิน')}</h2>
    <ul className="mt-3 space-y-2">{toFix.map(t=><li key={t.id}><button type="button" onClick={()=>openFix(t.id)} className="flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left shadow-sm">
     <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{t.clients.join(', ')} · {tripDate(t.date,language)}</span>
      <span className="block text-xs text-amber-800">{t.status==='rejected'?text('Sent back','ถูกส่งกลับ')+(t.decisionNote?`: ${t.decisionNote}`:''):text('No check-in at the client','ไม่ได้เช็กอินที่ลูกค้า')}</span></span>
     <span className="shrink-0 text-sm font-bold text-sky-700">{text('Fix','แก้ไข')}</span></button></li>)}</ul>
   </section>}
   {state?.eligible&&!state.configured&&<div className={card+' text-center'}><Clock className="mx-auto h-8 w-8 text-slate-300"/><p className="mt-2 text-sm text-slate-600">{text('Not ready yet. Check back soon.','ยังไม่พร้อม รอสักครู่')}</p></div>}
   {fixId>0&&state?.eligible&&state.trip?.id!==fixId&&<section className={card+' space-y-3'}>
    <h2 className="font-bold text-slate-900">{text('Edit this claim or add evidence?','แก้ไขรายการนี้หรือเพิ่มหลักฐาน?')}</h2>
    {fixing&&<div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3"><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{fixing.clients.join(', ')}</span><span className="text-xs text-slate-500">{tripDate(fixing.date,language)} · {money(fixing.km)} {text('km','กม.')}</span></span><span className="text-lg font-extrabold text-slate-900">฿{money(fixing.total)}</span></div>}
    {fixing?.status==='rejected'&&fixing.decisionNote&&<p className="rounded-2xl bg-rose-50 p-3 text-sm text-rose-800"><span className="font-semibold">{text('Reason','เหตุผล')}:</span> {fixing.decisionNote}</p>}
    {state.trip?<p className="text-sm text-slate-600">{text('Finish your open trip first, then fix this one.','จบทริปที่เปิดอยู่ก่อน แล้วค่อยแก้รายการนี้')}</p>
     :!fixing?.canFix?<p className="text-sm text-slate-600">{text('Can’t change it now. Tell accounting.','แก้ไม่ได้แล้ว แจ้งบัญชี')}</p>
     :<p className="text-sm text-slate-600">{text('Reopen to fix it. Not paid until you resend.','เปิดแก้ไข จะจ่ายเมื่อส่งใหม่')}</p>}
    {fixing&&<button type="button" className={secondary} onClick={()=>setForm(fixId)}><FileText className="h-4 w-4"/>{text('See the form','ดูใบขอเบิก')}</button>}
    {!state.trip&&fixing?.canFix&&<button type="button" className={primary} onClick={()=>void run(async()=>{const s=await travelAction('reopen',{tripId:fixId});setDone(null);setFix(0);return s;})}>{text('Edit this claim','แก้ไขรายการนี้')}</button>}
    <button type="button" className={secondary} onClick={()=>setFix(0)}>{!state.trip&&fixing?.canFix?text('No changes needed','ไม่ต้องแก้ไข'):text('Close','ปิด')}</button>
   </section>}
   {state?.eligible&&state.configured&&state.backdate?.allowed&&state.payee&&!editPayee&&!state.trip&&!past&&<button type="button" onClick={()=>{setPast(true);setDone(null);window.scrollTo({top:0,behavior:'smooth'});}} className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm shadow-sm"><History className="h-4 w-4 text-amber-600"/><span className="min-w-0 flex-1"><span className="block font-semibold text-slate-800">{text('Forgot to claim a trip?','ลืมเบิกทริป?')}</span><span className="block text-xs text-slate-500">{text('Claim a past day','เบิกย้อนหลัง')}</span></span><ChevronRight className="h-4 w-4 text-slate-300"/></button>}
   {state?.eligible&&state.configured&&(state.trip?state.trip.backdated?<PastTrip key={state.trip.id} trip={state.trip} text={text} run={run} language={language}/>:<OpenTrip key={state.trip.id} trip={state.trip} text={text} run={run} onForm={()=>setForm(state.trip!.id)}/>:!state.payee||editPayee?<PayeeForm state={state} text={text} run={run} onDone={state.payee?()=>setEditPayee(false):undefined}/>:past&&state.backdate?.allowed?<PastForm state={state} text={text} run={run} onClose={()=>setPast(false)}/>:<StartForm state={state} text={text} run={run}/>)}
   {state?.payee&&!editPayee&&!state.trip&&<button type="button" onClick={()=>setEditPayee(true)} className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-left text-sm shadow-sm"><Landmark className="h-4 w-4 text-slate-400"/><span className="min-w-0 flex-1 truncate text-slate-600">{text('Paid to','รับเงินเข้า')} {text(bankEn(state.payee.bank),state.payee.bank)} ••••{state.payee.account.slice(-4)}</span><span className="font-semibold text-sky-700">{text('Edit','แก้ไข')}</span></button>}
   {!!state?.recent.length&&<section className={card}>
    <h2 className="mb-3 font-bold text-slate-900">{text('Recent claims','รายการเบิกล่าสุด')}</h2>
    <ul className="space-y-2">{state.recent.map(t=><li key={t.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
     <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white text-center leading-none shadow-sm"><span><span className="block text-lg font-extrabold text-slate-900">{day(t.date).getDate()}</span><span className="block text-[10px] font-semibold text-slate-500 uppercase">{day(t.date).toLocaleDateString(th?'th-TH':'en-GB',{month:'short',timeZone:'Asia/Bangkok'})}</span></span></span>
     <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{t.clients.join(', ')}</span>
      <span className="mt-1 flex flex-wrap items-center gap-1.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusTone[t.status]}`}>{statusLabel(t.status,text)}</span>{t.backdated&&<span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{text('Past trip','ย้อนหลัง')}</span>}<span className="text-[11px] text-slate-500">{money(t.km)} {text('km','กม.')}</span>{t.originalsWaiting>0&&<span className="text-[11px] font-medium text-amber-700">· {text('paper due','ค้างใบเสร็จ')}</span>}</span>
      {t.status==='rejected'&&t.decisionNote&&<span className="mt-1 block text-[11px] text-rose-700">{text('Reason','เหตุผล')}: {t.decisionNote}</span>}
      {t.status==='flagged'&&t.flags.some(f=>f!=='backdated')&&<span className="mt-1 flex items-center gap-1 text-[11px] text-amber-700"><Flag className="h-3 w-3"/>{t.flags.filter(f=>f!=='backdated').map(f=>flagLabel(f,text)).join(', ')}</span>}
      <span className="mt-1 flex flex-wrap gap-x-4"><button type="button" onClick={()=>setForm(t.id)} className="py-1 text-xs font-semibold text-sky-700">{text('See the form','ดูใบขอเบิก')}</button>{t.canFix&&!state.trip&&t.id!==fixId&&<button type="button" onClick={()=>openFix(t.id)} className="py-1 text-xs font-semibold text-sky-700">{text('Edit or add evidence','แก้ไขหรือเพิ่มหลักฐาน')}</button>}</span></span>
     <span className="text-base font-extrabold text-slate-900">฿{money(t.total)}</span></li>)}</ul>
   </section>}
   {state&&<p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-slate-400"><ImagePlus className="h-3.5 w-3.5"/>{text(`Car ฿${money(state.settings.rate)}/km by road · tolls, parking, Grab and taxi by receipt`,`รถส่วนตัว ฿${money(state.settings.rate)}/กม. ตามถนน · ทางด่วน จอดรถ Grab แท็กซี่ ตามใบเสร็จ`)}</p>}
  </div>
 </main>;
}
