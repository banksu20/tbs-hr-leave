import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import ManageStaffCard from '../../src/components/ceo/ManageStaffCard';
import ManageInternCard,{type InternTermRow} from '../../src/components/ceo/ManageInternCard';
import {initialEmployees} from '../../src/data/mockEmployees';
import {LanguageProvider} from '../../src/hooks/useLanguage';
import '../../src/index.css';
const client=new QueryClient();
const realFetch=window.fetch.bind(window);
const saved:unknown[]=[];
window.fetch=async(input,init)=>{const url=String(input);if(url.includes('/api/intern-terms')&&init?.method==='POST'){saved.push(JSON.parse(String(init.body)));(window as unknown as {__saved:unknown[]}).__saved=saved;return new Response(JSON.stringify({ok:true}),{headers:{'Content-Type':'application/json'}});}return realFetch(input,init);};
const staff={...initialEmployees[0],leaves:[]};
const intern={...initialEmployees[1],employmentType:'intern',leaves:[]} as typeof staff;
export function App(){
 const [quota,setQuota]=useState(staff.quotas);
 const [term,setTerm]=useState<InternTermRow>({user_id:intern.id,months:4,start_date:'2026-11-01',end_date:'2027-02-28',personal_total:5,internshipBalances:[{type:'sick',total:2,approved:0,pending:0},{type:'annual',total:2,approved:0,pending:0},{type:'personal',total:5,approved:0,pending:0}]});
 void setTerm;
 return <div className="min-h-screen bg-slate-100 p-4 md:p-8 space-y-6 max-w-6xl mx-auto">
  <h2 className="font-bold text-xl">Full-time</h2>
  <ManageStaffCard employee={{...staff,quotas:quota}} year="2026" usage={[{type:'annual',used:2,total:quota.annualTotal},{type:'sick',used:1,total:quota.sickTotal},{type:'personal',used:0,total:quota.personalTotal}]} pending={0} defaultOpen onQuotaChange={p=>setQuota(q=>({...q,...p}))} onStartDateChange={async()=>{}} onOpenSheet={()=>{}} onRemove={()=>{}}/>
  <h2 className="font-bold text-xl">Intern</h2>
  <ManageInternCard employee={intern} term={term} timeline={{progress:0.2,daysToStart:-5,daysToEnd:80}} pending={0} supervisors={[]} supervisorIds={[]} defaultOpen busy={false} removing={false} onArchiveToggle={()=>{}} onDelete={()=>{}} onEditLeave={()=>{}} onCancelLeave={()=>{}}/>
 </div>;
}
createRoot(document.getElementById('root')!).render(<LanguageProvider><QueryClientProvider client={client}><App/></QueryClientProvider></LanguageProvider>);
