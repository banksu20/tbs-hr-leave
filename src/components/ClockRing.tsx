import {hours} from '@/lib/attendance';

export function Ring({value,target,live,label,sub}:{value:number;target:number;live:boolean;label:string;sub:string}){
 const r=54,c=2*Math.PI*r,pct=Math.min(1,target?value/target:0),over=value>target;
 return <div className="relative mx-auto h-40 w-40">
  <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
   <circle cx="64" cy="64" r={r} fill="none" stroke="#e2e8f0" strokeWidth="10"/>
   <circle cx="64" cy="64" r={r} fill="none" stroke={over?'#f59e0b':'#10b981'} strokeWidth="10" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c*(1-pct)} className="transition-[stroke-dashoffset] duration-700"/>
  </svg>
  <div className="absolute inset-0 flex flex-col items-center justify-center">
   {live&&<span className="mb-0.5 flex items-center gap-1 text-[11px] font-bold text-emerald-600"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"/><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500"/></span>{label}</span>}
   <span className="text-3xl font-extrabold tabular-nums text-slate-900">{hours(value)}</span>
   <span className="text-xs font-medium text-slate-500">{sub}</span>
  </div>
 </div>;
}
