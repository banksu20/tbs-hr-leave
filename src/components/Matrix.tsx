import type {Point} from '@/lib/voice';

export interface MatrixDot extends Point {key:string;label?:string;tone?:'now'|'team'|'other';prev?:Point|null}
const pos=(v:number)=>6+((Math.min(5,Math.max(1,v))-1)/4)*88;
const tones={now:'bg-slate-900 ring-white',team:'bg-sky-500 ring-white',other:'bg-violet-500/80 ring-white'};

export default function Matrix({x,y,dots,size='h-56',onPick,picked,trail,goal}:{x:string;y:string;dots:MatrixDot[];size?:string;onPick?:(key:string)=>void;picked?:string|null;trail?:Point[];goal?:Point|null}){
 return <div className="flex gap-2">
  <div className="flex w-4 items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[11px] font-bold text-slate-500">{y} →</span></div>
  <div className="min-w-0 flex-1">
   <div className={`relative ${size} overflow-hidden rounded-2xl ring-1 ring-slate-200`}>
    <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
     {(['B','D','A','C'] as const).map(q=><div key={q} className={`relative ${q==='D'?'bg-emerald-50':q==='A'?'bg-slate-50':'bg-white'} ${q==='B'||q==='A'?'border-r':''} ${q==='B'||q==='D'?'border-b':''} border-dashed border-slate-200`}><span className={`absolute text-xs font-extrabold text-slate-300 ${q==='B'?'top-2 left-2':q==='D'?'top-2 right-2':q==='A'?'bottom-2 left-2':'right-2 bottom-2'}`}>{q}</span></div>)}
    </div>
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
     {trail&&trail.length>1&&<polyline points={trail.map(p=>`${pos(p.x)},${100-pos(p.y)}`).join(' ')} fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke"/>}
     {dots.filter(d=>d.prev).map(d=><line key={d.key} x1={pos(d.prev!.x)} y1={100-pos(d.prev!.y)} x2={pos(d.x)} y2={100-pos(d.y)} stroke="#94a3b8" strokeWidth="0.6" strokeDasharray="1.5 1.5" vectorEffect="non-scaling-stroke"/>)}
    </svg>
    {trail?.slice(0,-1).map((p,i)=><span key={i} className="absolute h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-slate-300" style={{left:`${pos(p.x)}%`,bottom:`${pos(p.y)}%`}}/>)}
    {goal&&<span className="absolute h-5 w-5 -translate-x-1/2 translate-y-1/2 rounded-full border-[3px] border-indigo-600 bg-white/40" style={{left:`${pos(goal.x)}%`,bottom:`${pos(goal.y)}%`}}/>}
    {dots.map(d=>{const style={left:`${pos(d.x)}%`,bottom:`${pos(d.y)}%`};const cls=`absolute -translate-x-1/2 translate-y-1/2 rounded-full ring-2 shadow ${tones[d.tone??'other']} ${picked===d.key?'h-5 w-5 ring-amber-400':'h-3.5 w-3.5'}`;
     return onPick?<button key={d.key} type="button" title={d.label} aria-label={d.label} onClick={()=>onPick(d.key)} className={cls} style={style}/>:<span key={d.key} title={d.label} className={cls} style={style}/>;})}
   </div>
   <p className="mt-1 text-center text-[11px] font-bold text-slate-500">{x} →</p>
  </div>
 </div>;
}
