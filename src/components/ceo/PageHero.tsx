import type {ComponentType,ReactNode} from 'react';

export const panel='rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-100';
export const panelBare='rounded-3xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden';
export const panelTitle='text-lg font-extrabold text-slate-900';

const tones={
 emerald:{bg:'from-emerald-500 via-teal-600 to-cyan-700 shadow-emerald-900/10',soft:'text-emerald-50'},
 violet:{bg:'from-violet-500 via-indigo-600 to-sky-700 shadow-indigo-900/10',soft:'text-indigo-50'},
 sky:{bg:'from-sky-500 via-blue-600 to-indigo-700 shadow-blue-900/10',soft:'text-sky-50'},
 cyan:{bg:'from-cyan-500 via-sky-600 to-blue-700 shadow-cyan-900/10',soft:'text-cyan-50'},
 amber:{bg:'from-amber-500 via-orange-500 to-rose-600 shadow-orange-900/10',soft:'text-amber-50'},
 rose:{bg:'from-rose-500 via-pink-600 to-fuchsia-700 shadow-rose-900/10',soft:'text-rose-50'},
 slate:{bg:'from-slate-600 via-slate-700 to-slate-900 shadow-slate-900/10',soft:'text-slate-200'},
} as const;
export type HeroTone=keyof typeof tones;
export type HeroStat=[label:string,value:ReactNode,alert?:boolean];

export default function PageHero({title,icon:Icon,tone='cyan',subtitle,badge,action,stats,footer}:{title:ReactNode;icon?:ComponentType<{className?:string}>;tone?:HeroTone;subtitle?:ReactNode;badge?:ReactNode;action?:ReactNode;stats?:HeroStat[];footer?:ReactNode}){
 const t=tones[tone];
 return <section className={`relative overflow-hidden rounded-3xl bg-linear-to-br/srgb ${t.bg} p-6 text-white shadow-lg`}>
  <span className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-white/10"/><span className="pointer-events-none absolute -bottom-16 left-10 h-40 w-40 rounded-full bg-white/5"/>
  <div className="relative flex flex-wrap items-start justify-between gap-4">
   <div className="min-w-0">
    <h1 className="flex items-center gap-2 text-2xl font-extrabold">{Icon&&<Icon className="h-6 w-6 shrink-0"/>}{title}</h1>
    {subtitle&&<p className={`mt-1 text-sm ${t.soft}`}>{subtitle}</p>}
    {badge&&<div className="mt-2">{badge}</div>}
   </div>
   {action&&<div className="flex flex-wrap items-center gap-2">{action}</div>}
  </div>
  {stats&&stats.length>0&&<div className={`relative mt-5 grid grid-cols-2 gap-2 ${stats.length>=4?'sm:grid-cols-4':stats.length===3?'sm:grid-cols-3':''}`}>{stats.map(([k,v,alert])=><div key={k} className="rounded-2xl bg-white/15 px-4 py-3 backdrop-blur-sm"><p className={`text-xs font-medium ${t.soft}`}>{k}</p><p className={`text-2xl font-extrabold tabular-nums ${alert?'text-amber-200':'text-white'}`}>{v}</p></div>)}</div>}
  {footer&&<div className={`relative mt-4 text-xs ${t.soft}`}>{footer}</div>}
 </section>;
}

export const heroButton='inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/40 transition hover:bg-white/25 disabled:opacity-50';
export const heroInput='rounded-full bg-white/15 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/40 placeholder:text-white/70 focus:outline-hidden focus:ring-2 focus:ring-white';
