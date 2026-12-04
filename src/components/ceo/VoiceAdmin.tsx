import {useCallback,useEffect,useMemo,useState} from 'react';
import {ClipboardList,Eye,Loader2,Pencil,Lock,MessageCircleHeart,Power,Reply,Search,Tag,UserPlus,X} from 'lucide-react';
import {useDashboardText} from '@/hooks/useDashboardText';
import {useLanguage} from '@/hooks/useLanguage';
import Matrix,{type MatrixDot} from '@/components/Matrix';
import {quadrant,type VoiceStatus} from '@/lib/voice';
import SurveyEditor from './SurveyEditor';
import {saveSurvey,closeSurveyRound,loadVoiceOverview,openSurveyRound,replyVoice,saveVoiceOn,saveVoiceTester,setVoiceTopic,type AdminSurvey,type AdminVoiceItem,type VoiceOverview} from '@/lib/hrAdmin';

type Group={key:string;topic:string|null;items:AdminVoiceItem[];people:number;severity:number|null;score:number;status:VoiceStatus};
type Draft={ids:number[];title:string;status:VoiceStatus;reply:string};
const panel='rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100';
const field='w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm focus:border-indigo-400 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-200';
const closed=(s:VoiceStatus)=>s==='done'||s==='not_doing';
const chip:Record<VoiceStatus,string>={new:'bg-amber-50 text-amber-700',received:'bg-sky-50 text-sky-700',in_progress:'bg-violet-50 text-violet-700',done:'bg-emerald-50 text-emerald-700',not_doing:'bg-rose-50 text-rose-700'};
const label:Record<VoiceStatus,string>={new:'New',received:'Received',in_progress:'In progress',done:'Done',not_doing:'Not doing'};

export default function VoiceAdmin(){
 const dt=useDashboardText();
 const {language}=useLanguage();const th=language==='th';
 const [data,setData]=useState<VoiceOverview|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[tab,setTab]=useState<'open'|'closed'>('open'),[draft,setDraft]=useState<Draft|null>(null),[topics,setTopics]=useState<Record<number,string>>({}),[adding,setAdding]=useState(false),[query,setQuery]=useState(''),[view,setView]=useState<string|null>(null),[picked,setPicked]=useState<string|null>(null);
 const [editor,setEditor]=useState<{code:string;mode:'edit'|'preview'}|null>(null);
 useEffect(()=>{loadVoiceOverview().then(setData).catch(e=>setError((e as Error).message));},[]);
 useEffect(()=>{if(!draft&&!adding)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape'){setDraft(null);setAdding(false);}};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[draft,adding]);
 const act=useCallback(async(key:string,fn:()=>Promise<VoiceOverview>)=>{setBusy(key);setError('');try{setData(await fn());return true;}catch(e){setError((e as Error).message);return false;}finally{setBusy('');}},[]);
 const groups=useMemo(()=>{const items=(data?.feedback??[]).filter(f=>tab==='open'?!closed(f.status):closed(f.status));const map=new Map<string,AdminVoiceItem[]>();for(const f of items){const k=f.topic?`t:${f.topic.toLowerCase()}`:`i:${f.id}`;map.set(k,[...(map.get(k)??[]),f]);}
  return [...map.entries()].map(([key,list]):Group=>{const people=new Set(list.map(f=>f.userId)).size,severity=list.reduce<number|null>((m,f)=>f.severity&&(!m||f.severity>m)?f.severity:m,null);const order:VoiceStatus[]=['new','received','in_progress','done','not_doing'];const status=order.find(s=>list.some(f=>f.status===s))??'new';return {key,topic:list[0].topic,items:list,people,severity,score:people*(severity??1),status};})
  .sort((a,b)=>Number(!!b.topic)-Number(!!a.topic)||b.score-a.score||b.items[0].createdAt.localeCompare(a.items[0].createdAt));},[data,tab]);
 const known=useMemo(()=>[...new Set((data?.feedback??[]).map(f=>f.topic).filter((t):t is string=>!!t))].sort(),[data]);
 const testers=useMemo(()=>data?.people.filter(p=>p.tester)??[],[data]);
 const matches=useMemo(()=>{const q=query.trim().toLowerCase();const rest=data?.people.filter(p=>!p.tester)??[];return q?rest.filter(p=>`${p.name} ${p.department??''}`.toLowerCase().includes(q)):rest;},[data,query]);
 const when=(iso:string)=>new Date(iso).toLocaleDateString(th?'th-TH':'en-GB',{day:'numeric',month:'short',timeZone:'Asia/Bangkok'});
 const sendReply=async()=>{if(!draft)return;const d=draft;if(await act('reply',()=>replyVoice(d.ids,d.status,d.reply.trim())))setDraft(null);};
 const saveTopic=async(id:number)=>{const t=(topics[id]??'').trim();if(!t)return;if(await act(`topic-${id}`,()=>setVoiceTopic([id],t,null)))setTopics(x=>{const n={...x};delete n[id];return n;});};
 if(!data)return <div className={panel}>{error?<p role="alert" className="text-sm text-red-700">{error}</p>:<p className="flex items-center gap-2 text-slate-500"><Loader2 className="h-4 w-4 animate-spin"/>{dt('Loading…')}</p>}</div>;
 const s=data.settings;
 const fresh=data.feedback.filter(f=>f.status==='new').length;
 const openTopics=new Set(data.feedback.filter(f=>!closed(f.status)).map(f=>f.topic?f.topic.toLowerCase():`#${f.id}`)).size;
 const live=data.surveys.filter(v=>v.round&&!v.round.closedAt).length;
 const stats:[string,number][]=[[dt('New'),fresh],[dt('Open topics'),openTopics],[dt('Surveys open'),live],[dt('Testers'),testers.length]];
 const current=data.surveys.find(v=>v.code===view)??null;
 return <div className="space-y-5">
  <section className="relative overflow-hidden rounded-3xl bg-linear-to-br/srgb from-violet-500 via-indigo-600 to-sky-700 p-6 text-white shadow-lg shadow-indigo-900/10">
   <span className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-white/10"/>
   <div className="relative flex flex-wrap items-start justify-between gap-4">
    <div>
     <h1 className="flex items-center gap-2 text-2xl font-extrabold"><MessageCircleHeart className="h-6 w-6"/>{dt('Feedback & surveys')}</h1>
     <span className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${s.enabled?'bg-white text-indigo-700':'bg-white/15 text-white'}`}><span className={`h-2 w-2 rounded-full ${s.enabled?'bg-emerald-500':'bg-white/60'}`}/>{s.enabled?dt('On for everyone'):dt('Testers only')}</span>
    </div>
    <button type="button" disabled={!!busy} onClick={()=>void act('on',()=>saveVoiceOn(!s.enabled))} className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold shadow-sm transition disabled:opacity-50 ${s.enabled?'bg-white/15 text-white ring-1 ring-white/40 hover:bg-white/25':'bg-white text-indigo-700 hover:bg-indigo-50'}`}>{busy==='on'?<Loader2 className="h-4 w-4 animate-spin"/>:<Power className="h-4 w-4"/>}{s.enabled?dt('Turn off'):dt('Turn on')}</button>
   </div>
   <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">{stats.map(([k,v])=><div key={k} className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur-sm"><p className="text-xs font-medium text-indigo-50">{k}</p><p className="text-2xl font-extrabold tabular-nums">{v}</p></div>)}</div>
   <div className="relative mt-4 flex flex-wrap items-center gap-1.5">
    {testers.map(p=><span key={p.id} className="inline-flex items-center gap-1 rounded-full bg-white/15 py-1 pr-1 pl-3 text-xs font-semibold">{p.name}<button type="button" aria-label={dt('Remove {0}',[p.name])} disabled={!!busy} onClick={()=>void act(`t-${p.id}`,()=>saveVoiceTester(p.id,false))} className="rounded-full p-0.5 hover:bg-white/20"><X className="h-3 w-3"/></button></span>)}
    <button type="button" onClick={()=>{setQuery('');setAdding(true);}} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-indigo-700"><UserPlus className="h-3.5 w-3.5"/>{dt('Add tester')}</button>
   </div>
  </section>
  {error&&<p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

  <section className={panel}>
   <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 className="text-lg font-extrabold text-slate-900">{dt('Feedback')}</h2>
    <div className="flex rounded-full bg-slate-100 p-1 text-xs font-bold">{(['open','closed'] as const).map(k=><button key={k} type="button" aria-pressed={tab===k} onClick={()=>setTab(k)} className={`rounded-full px-3 py-1.5 ${tab===k?'bg-white text-slate-900 shadow-xs':'text-slate-500'}`}>{k==='open'?dt('Open'):dt('Closed')}</button>)}</div>
   </div>
   {groups.length===0&&<p className="mt-4 text-sm text-slate-500">{dt('Nothing here yet.')}</p>}
   <ul className="mt-4 space-y-3">{groups.map(g=><li key={g.key} className={`rounded-2xl border p-4 ${g.topic?'border-slate-200':'border-dashed border-amber-200 bg-amber-50/40'}`}>
    <div className="flex flex-wrap items-center gap-2">
     {g.topic?<span className="inline-flex items-center gap-1 text-base font-extrabold text-slate-900"><Tag className="h-4 w-4 text-indigo-500"/>{g.topic}</span>:<span className="text-xs font-bold text-amber-700">{dt('No topic yet')}</span>}
     <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${chip[g.status]}`}>{dt(label[g.status])}</span>
     {g.topic&&<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{g.people===1?dt('1 person'):dt('{0} people',[g.people])}</span>}
     <span className="ml-auto flex items-center gap-1">
      {g.topic&&<span className="mr-1 flex items-center gap-0.5" role="group" aria-label={dt('How serious')}>{[1,2,3].map(n=><button key={n} type="button" disabled={!!busy} aria-pressed={g.severity===n} title={dt('How serious')} onClick={()=>void act(`sev-${g.key}`,()=>setVoiceTopic(g.items.map(f=>f.id),g.topic!,g.severity===n?null:n))} className={`h-7 w-7 rounded-lg text-xs font-extrabold ${g.severity&&n<=g.severity?'bg-rose-500 text-white':'bg-slate-100 text-slate-400'}`}>{n}</button>)}</span>}
      <button type="button" onClick={()=>setDraft({ids:g.items.map(f=>f.id),title:g.topic??g.items[0].name,status:g.status==='new'?'received':g.status,reply:g.items.find(f=>f.reply)?.reply??''})} className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white"><Reply className="h-3.5 w-3.5"/>{g.items.length>1?dt('Reply to {0}',[g.people]):dt('Reply')}</button>
     </span>
    </div>
    <ul className="mt-3 space-y-2">{g.items.map(f=><li key={f.id} className="rounded-xl bg-white p-3 ring-1 ring-slate-100">
     <p className="flex flex-wrap items-baseline gap-x-2 text-xs"><span className="font-bold text-slate-900">{f.name}</span><span className="text-slate-400">{f.department??''} · {when(f.createdAt)}</span></p>
     <p className="mt-1 text-sm whitespace-pre-line text-slate-700">{f.body}</p>
     {!g.topic&&<div className="mt-2 flex gap-2"><input list="voice-topics" value={topics[f.id]??''} onChange={e=>setTopics(x=>({...x,[f.id]:e.target.value}))} onKeyDown={e=>{if(e.key==='Enter')void saveTopic(f.id);}} maxLength={80} placeholder={dt('Topic, e.g. Office')} className={field+' py-1.5'}/><button type="button" disabled={!!busy||!(topics[f.id]??'').trim()} onClick={()=>void saveTopic(f.id)} className="shrink-0 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white disabled:opacity-40">{dt('Group')}</button></div>}
     {f.reply&&<p className="mt-2 rounded-lg bg-indigo-50 p-2 text-xs text-indigo-900"><span className="font-bold">{dt('Reply')}:</span> {f.reply}{f.seen&&<span className="ml-1 text-indigo-500">· {dt('Seen')}</span>}</p>}
    </li>)}</ul>
   </li>)}</ul>
   <datalist id="voice-topics">{known.map(t=><option key={t} value={t}/>)}</datalist>
  </section>

  <section className={panel}>
   <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900"><ClipboardList className="h-5 w-5 text-indigo-600"/>{dt('Surveys')}</h2>
   <div className="mt-4 grid gap-3 sm:grid-cols-2">{data.surveys.map(v=>{const on=!!v.round&&!v.round.closedAt,answered=v.round?.answered??0,pct=v.invited?Math.min(100,answered/v.invited*100):0;return <div key={v.code} className={`rounded-2xl border p-4 ${view===v.code?'border-indigo-300 ring-2 ring-indigo-100':'border-slate-200'}`}>
    <div className="flex items-start gap-3">
     <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-sm font-extrabold ${on?'bg-indigo-600 text-white':'bg-slate-100 text-slate-500'}`}>{v.code}</span>
     <div className="min-w-0 flex-1"><p className="font-bold text-slate-900">{th?v.titleTh:v.titleEn}</p><p className="text-[11px] text-slate-500">{th?v.xTh:v.xEn} × {th?v.yTh:v.yEn}</p></div>
    </div>
    <p className="mt-3 flex justify-between text-xs font-semibold text-slate-600"><span>{on?dt('Open since {0}',[when(v.round!.openedAt)]):v.round?dt('Closed {0}',[when(v.round.closedAt!)]):dt('Not sent yet')}</span>{v.round&&<span className="tabular-nums">{answered}/{v.invited}</span>}</p>
    {v.round&&<div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-500" style={{width:`${pct}%`}}/></div>}
    <div className="mt-3 flex gap-2">
     <button type="button" disabled={!!busy} onClick={()=>void act(`r-${v.code}`,()=>on?closeSurveyRound(v.code):openSurveyRound(v.code))} className={`flex-1 rounded-xl py-2 text-xs font-bold disabled:opacity-50 ${on?'bg-slate-100 text-slate-700':'bg-indigo-600 text-white'}`}>{busy===`r-${v.code}`?<Loader2 className="mx-auto h-4 w-4 animate-spin"/>:on?dt('Close survey'):v.round?dt('Send new round'):dt('Send to staff')}</button>
     {!!answered&&<button type="button" onClick={()=>{setPicked(null);setView(view===v.code?null:v.code);}} className="flex-1 rounded-xl bg-slate-900 py-2 text-xs font-bold text-white">{view===v.code?dt('Hide results'):dt('Results')}</button>}
    </div>
    <div className="mt-2 flex gap-2">
     <button type="button" onClick={()=>setEditor({code:v.code,mode:'preview'})} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-50 py-2 text-xs font-bold text-indigo-700"><Eye className="h-3.5 w-3.5"/>{dt('Preview')}</button>
     <button type="button" disabled={on} title={on?dt('This survey is open. Close it before editing.'):undefined} onClick={()=>setEditor({code:v.code,mode:'edit'})} className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"><Pencil className="h-3.5 w-3.5"/>{dt('Edit')}</button>
    </div>
   </div>;})}</div>
   {(()=>{const e=editor&&data.surveys.find(v=>v.code===editor.code);if(!e)return null;return <SurveyEditor key={e.code} survey={e} about={e.about} mode={editor!.mode} locked={!!e.round&&!e.round.closedAt} busy={busy==='survey'} onClose={()=>setEditor(null)} onSave={d=>void act('survey',()=>saveSurvey(d)).then(ok=>{if(ok)setEditor(null);})}/>;})()}
   {current&&<Results survey={current} scores={data.scores} picked={picked} onPick={setPicked}/>}
  </section>

  {draft&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={()=>setDraft(null)}>
   <div role="dialog" aria-modal="true" aria-label={dt('Reply')} onClick={e=>e.stopPropagation()} className="w-full rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-3xl">
    <div className="flex items-center justify-between"><p className="text-lg font-extrabold text-slate-900">{dt('Reply')} · {draft.title}</p><button type="button" aria-label={dt('Close')} onClick={()=>setDraft(null)} className="rounded-full bg-slate-100 p-1.5 text-slate-500"><X className="h-4 w-4"/></button></div>
    <p className="mt-1 text-xs text-slate-500">{draft.ids.length>1?dt('Everyone in this topic sees the reply in the app.'):dt('They see the reply in the app.')}</p>
    <div className="mt-4 grid grid-cols-2 gap-2">{(['received','in_progress','done','not_doing'] as const).map(k=><button key={k} type="button" aria-pressed={draft.status===k} onClick={()=>setDraft({...draft,status:k})} className={`rounded-xl py-2 text-xs font-bold ${draft.status===k?'bg-indigo-600 text-white':'bg-slate-100 text-slate-600'}`}>{dt(label[k])}</button>)}</div>
    <textarea rows={4} maxLength={1000} value={draft.reply} onChange={e=>setDraft({...draft,reply:e.target.value})} placeholder={draft.status==='not_doing'?dt('Say why'):dt('What happens next')} className={field+' mt-3'}/>
    <button type="button" disabled={!!busy||(draft.status==='not_doing'&&!draft.reply.trim())} onClick={()=>void sendReply()} className="mt-4 w-full rounded-2xl bg-indigo-600 py-3 font-bold text-white disabled:opacity-50">{busy==='reply'?dt('Saving…'):dt('Send reply')}</button>
   </div>
  </div>}

  {adding&&<div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" onClick={()=>setAdding(false)}>
   <div role="dialog" aria-modal="true" aria-label={dt('Add tester')} onClick={e=>e.stopPropagation()} className="flex max-h-[80dvh] w-full flex-col rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-3xl">
    <div className="flex items-center justify-between"><p className="text-lg font-extrabold text-slate-900">{dt('Add tester')}</p><button type="button" aria-label={dt('Close')} onClick={()=>setAdding(false)} className="rounded-full bg-slate-100 p-1.5 text-slate-500"><X className="h-4 w-4"/></button></div>
    <label className="relative mt-3 block"><Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"/><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder={dt('Search name or team')} className={field+' pl-9'}/></label>
    <ul role="listbox" className="mt-3 min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">{matches.map(p=><li key={p.id}><button type="button" disabled={!!busy} onClick={()=>void act(`t-${p.id}`,()=>saveVoiceTester(p.id,true)).then(ok=>{if(ok)setAdding(false);})} className="flex w-full items-center justify-between gap-3 px-1 py-2.5 text-left text-sm hover:bg-slate-50"><span className="font-semibold text-slate-900">{p.name}</span><span className="text-xs text-slate-500">{p.department??''}</span></button></li>)}</ul>
    {!matches.length&&<p className="py-6 text-center text-sm text-slate-500">{dt('No matches')}</p>}
   </div>
  </div>}
 </div>;
}

function Results({survey,scores,picked,onPick}:{survey:AdminSurvey;scores:boolean;picked:string|null;onPick:(k:string|null)=>void}){
 const dt=useDashboardText();
 const {language}=useLanguage();const th=language==='th';
 const x=th?survey.xTh:survey.xEn,y=th?survey.yTh:survey.yEn;
 const leads=useMemo(()=>{if(survey.about!=='lead')return [];const m=new Map<string,{id:string;name:string;xs:number[];ys:number[]}>();for(const r of survey.responses){if(!r.aboutId)continue;const e=m.get(r.aboutId)??{id:r.aboutId,name:r.about??'',xs:[],ys:[]};e.xs.push(r.x);e.ys.push(r.y);m.set(r.aboutId,e);}
  return [...m.values()].map(e=>({id:e.id,name:e.name,count:e.xs.length,x:e.xs.reduce((a,b)=>a+b,0)/e.xs.length,y:e.ys.reduce((a,b)=>a+b,0)/e.ys.length}));},[survey]);
 const rows=survey.about==='lead'?leads.map(l=>({key:l.id,name:l.name,sub:dt('{0} answers',[l.count]),x:l.x,y:l.y,prev:null})):survey.responses.map(r=>({key:r.userId,name:r.name,sub:r.department??'',x:r.x,y:r.y,prev:r.prev}));
 const dots:MatrixDot[]=[...rows.map(r=>({key:r.key,x:r.x,y:r.y,label:r.name,tone:'other' as const,prev:r.prev})),...(survey.average?[{key:'avg',x:survey.average.x,y:survey.average.y,label:dt('Average'),tone:'team' as const}]:[])];
 return <div className="mt-5 rounded-2xl bg-slate-50 p-4">
  <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="font-extrabold text-slate-900">{survey.code} · {th?survey.titleTh:survey.titleEn}</p>{survey.average&&<p className="text-xs font-semibold text-slate-600"><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-sky-500"/>{dt('Average')} {x} {survey.average.x.toFixed(1)} · {y} {survey.average.y.toFixed(1)}</p>}</div>
  {!scores&&<p className="mt-3 flex items-center gap-2 rounded-xl bg-white p-3 text-xs text-slate-600"><Lock className="h-4 w-4 shrink-0"/>{dt('Only HR, admin and the CEO see each person’s answers.')}</p>}
  <div className="mt-4 grid gap-4 md:grid-cols-2">
   <div className="rounded-2xl bg-white p-3"><Matrix x={x} y={y} dots={scores?dots:dots.filter(d=>d.key==='avg')} picked={picked} onPick={scores?k=>onPick(k===picked?null:k):undefined}/></div>
   {scores&&<ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-2xl bg-white">{rows.map(r=><li key={r.key}><button type="button" onClick={()=>onPick(r.key===picked?null:r.key)} className={`flex w-full items-center gap-3 px-3 py-2 text-left ${picked===r.key?'bg-amber-50':''}`}>
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-100 text-xs font-extrabold text-violet-700">{quadrant(r)}</span>
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{r.name}</span><span className="block truncate text-[11px] text-slate-500">{r.sub}</span></span>
    <span className="text-right text-xs tabular-nums text-slate-600">{r.x.toFixed(1)} · {r.y.toFixed(1)}{r.prev&&<span className="block text-[10px] text-slate-400">{dt('was {0}',[`${r.prev.x.toFixed(1)} · ${r.prev.y.toFixed(1)}`])}</span>}</span>
   </button></li>)}</ul>}
  </div>
 </div>;
}
