import {createRoot} from 'react-dom/client';
import {Users,GraduationCap,Car,CalendarDays,ShieldCheck,BookOpen,UserCog,RefreshCw,Download} from 'lucide-react';
import PageHero,{panel,panelTitle,heroButton,heroInput} from '../../src/components/ceo/PageHero';
import '../../src/index.css';
const pill=(on:boolean,text:string)=><span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${on?'bg-white text-emerald-700':'bg-white/15 text-white'}`}><span className={`h-2 w-2 rounded-full ${on?'bg-emerald-500':'bg-white/60'}`}/>{text}</span>;
export const Row=({name,sub,right}:{name:string;sub:string;right:string})=><div className="flex items-center justify-between rounded-2xl border p-4"><div><p className="font-semibold">{name}</p><p className="text-sm text-slate-500">{sub}</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">{right}</span></div>;
export const Section=({label,children}:{label:string;children:React.ReactNode})=><div className="space-y-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">{label}</p>{children}</div>;
export function App(){return <div className="min-h-screen bg-slate-100 p-4 md:p-8"><div className="max-w-4xl mx-auto space-y-10">
 <div className="rounded-2xl bg-amber-100 p-3 text-center text-sm">Style demo · sample numbers · HR dashboard only</div>
 <Section label="Full-time (leave)"><PageHero title="Full-time leave" icon={Users} tone="cyan" subtitle="Leave, quotas and approvals for full-time staff" action={<><input className={`${heroInput} w-24`} defaultValue="2026" aria-label="Year"/><button className={heroButton}><RefreshCw className="h-4 w-4"/>Refresh</button></>} stats={[['Staff','24'],['Waiting for you','3',true],['On leave today','2'],['Over quota','1',true]]}/>
  <div className={panel}><h2 className={panelTitle}>Waiting for approval</h2><div className="mt-3 space-y-2"><Row name="Poramee T." sub="Annual · 3–4 Dec · 2 days" right="Pending"/><Row name="Mint K." sub="Personal · 5 Dec · 1 day" right="Pending"/></div></div></Section>
 <Section label="Interns"><PageHero title="Intern leave" icon={GraduationCap} tone="violet" subtitle="Internship dates, allowances and requests" stats={[['Active interns','9'],['Waiting for you','1',true],['Ending in 30 days','2'],['New sign-ups','1']]}/></Section>
 <Section label="Travel claims"><PageHero title="Travel claims" icon={Car} tone="sky" subtitle="Client visits, mileage and monthly payouts" action={<button className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-blue-700 shadow-sm"><Download className="h-4 w-4"/>Monthly form</button>} stats={[['Trips this month','37'],['To check','4',true],['Payout','฿6,420'],['Paper due','2']]}/></Section>
 <Section label="Company holidays"><PageHero title="Company holidays" icon={CalendarDays} tone="amber" subtitle="Days off for everyone this year" stats={[['Holidays','16'],['Next','5 Dec']]}/></Section>
 <Section label="Employee records"><PageHero title="Employee records" icon={UserCog} tone="slate" subtitle="Past staff keep their leave history" badge={pill(true,'12 active')}/></Section>
 <Section label="SOPs · Delivery alerts"><div className="grid gap-4 md:grid-cols-2"><PageHero title="Company SOPs" icon={BookOpen} tone="emerald"/><PageHero title="Delivery alerts" icon={ShieldCheck} tone="rose" badge={pill(true,'LINE working')}/></div></Section>
</div></div>;}
createRoot(document.getElementById('root')!).render(<App/>);
