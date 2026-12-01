import {useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {useDashboardText} from '@/hooks/useDashboardText';
import {internAllowance} from '@/lib/internAllowance';
import {saveInternAllowance,type InternQuotaPatch} from '@/lib/internAllowanceSave';
import QuotaField from './QuotaField';
import type {InternTermRow} from './ManageInternCard';

export default function InternAllowances({userId,term}:{userId:string;term?:InternTermRow}){
 const dt=useDashboardText(),client=useQueryClient();
 const [state,setState]=useState<''|'saving'|'saved'>(''),[error,setError]=useState('');
 const calc=term?internAllowance(term.start_date,term.end_date):null;
 const changed=!!term&&[term.annual_total,term.sick_total,term.personal_total].some(v=>v!==null&&v!==undefined);
 const save=async(patch:InternQuotaPatch)=>{setState('saving');setError('');try{await saveInternAllowance(userId,term,patch);setState('saved');await client.invalidateQueries({queryKey:['intern-terms']});}catch(err){setState('');setError((err as Error).message);}};
 return <div className="rounded-3xl bg-white p-4 space-y-3 shadow-sm ring-1 ring-slate-100">
  <h3 className="font-semibold">{dt("Allowances for this internship")}</h3>
  {term&&calc?<>
   <div className="flex flex-wrap gap-3">
    <QuotaField label={dt("Annual")} value={term.annual_total??calc.annual} onSave={annualTotal=>void save({annualTotal})}/>
    <QuotaField label={dt("Sick")} value={term.sick_total??calc.sick} onSave={sickTotal=>void save({sickTotal})}/>
    <QuotaField label={dt("Personal")} value={term.personal_total??calc.personal} onSave={personalTotal=>void save({personalTotal})}/>
   </div>
   <p className="text-xs text-slate-500">{dt("Changes save when you leave a field.")} {changed?dt("Some allowances were changed by HR."):dt("Calculated from the internship dates.")}</p>
   {changed&&<button type="button" className="border rounded-lg px-3 py-1 text-sm bg-white hover:bg-slate-50 disabled:opacity-50" disabled={state==='saving'} onClick={()=>void save({annualTotal:null,sickTotal:null,personalTotal:null})}>{dt("Use calculated allowances")}</button>}
   {state==='saved'&&<p className="text-emerald-700 text-sm">{dt("Saved")}</p>}
  </>:<p className="text-sm text-amber-700">{dt("Save the internship dates first.")}</p>}
  {error&&<p role="alert" className="text-red-700 text-sm">{error}</p>}
 </div>;
}
