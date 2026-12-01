import {useLanguage} from "@/hooks/useLanguage";
import {useDashboardText} from "@/hooks/useDashboardText";
import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchHistory, restoreLeave, type ChangeEvent } from '@/lib/api';
import type { Employee } from '@/data/mockEmployees';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

function changedFields(event: ChangeEvent) {
  return [...new Set([...Object.keys(event.before??{}),...Object.keys(event.after??{})])]
    .filter(key=>!['updated_at','created_at','user_id','id','source','account_user_id','accountId','request_revision'].includes(key)&&JSON.stringify(event.before?.[key])!==JSON.stringify(event.after?.[key]));
}
const labels: Record<string,string> = {dates:'Dates to cancel',decision_reason:'Decision note',decided_at:'Decision time',request_id:'Leave request number',rollover_source_year:'Rolled over from year',rollover_source_unused:'Unused annual days at last rollover review',annual_total:'Annual allowance',sick_total:'Sick allowance',personal_total:'Personal allowance',carried_over:'Carried days',carryover_expires_on:'Carryover expiry',leave_days:'Number of days',leave_type:'Leave type',start_date:'First day',end_date:'Last day',selected_dates:'Leave dates',half_day_period:'Time of day',reason:'Employee’s reason',rejection_reason:'Rejection reason',status:'Status',first_name:'First name',last_name:'Last name',nickname:'Nickname',tbs_id:'Employee number',note:'Note',year:'Allowance year',department:'Department',user_name:'Employee name',start_date_employment:'Employment start'};
function activity(event:ChangeEvent) {
  if(event.entity==='employee_cancellation')return ({cancel:'Employee cancelled pending leave','request cancellation':'Employee requested cancellation','approve cancellation':'Cancellation approved','reject cancellation':'Cancellation rejected — leave kept'} as Record<string,string>)[event.action]??'Cancellation updated';
  if(event.entity==='leave_requests')return ({insert:'Leave request added',approve:'Leave approved',reject:'Leave rejected',cancel:'Leave cancelled',restore:'Cancellation undone',update:'Leave request updated',delete:'Leave record removed'} as Record<string,string>)[event.action]??'Leave updated';
  return event.entity==='leave_quotas'?(event.action==='insert'?'Leave allowance created':'Leave allowance updated'):'Employee details updated';
}
const show=(value:unknown)=>value===null||value===undefined?'—':Array.isArray(value)?value.join(', '):typeof value==='object'?'Updated details':String(value);
const showField=(key:string,value:unknown)=>value===null&&['annual_total','sick_total'].includes(key)?'Unlimited':show(value);
export default function ChangeHistory({employees,cohort='employee'}: {employees: Employee[];cohort?:'employee'|'intern'}) {
 const dt = useDashboardText();
 const {language}=useLanguage();

  const [userId,setUserId]=useState('');
  const client=useQueryClient();
  const history=useInfiniteQuery({queryKey:['history',cohort,userId],initialPageParam:undefined as string|undefined,
    queryFn:({pageParam})=>fetchHistory(userId||undefined,pageParam,cohort),getNextPageParam:page=>page.nextCursor??undefined});
  const undo=useMutation({mutationFn:(event:ChangeEvent)=>restoreLeave(event.recordId,event.id),onSuccess:async()=>{
    toast.success(dt("Cancellation undone")); await Promise.all([client.invalidateQueries({queryKey:['history']}),client.invalidateQueries({queryKey:['employees']})]);
  },onError:(error)=>toast.error(error.message)});
  return <section className="rounded-3xl bg-white p-4 space-y-4 shadow-sm ring-1 ring-slate-100">
    <div className="flex flex-wrap items-center gap-3"><h2 className="text-lg font-bold">{dt("Change history")}</h2>
      <label>{dt("Employee")} <select className="border rounded p-2" value={userId} onChange={e=>setUserId(e.target.value)}><option value="">{dt("All employees")}</option>{employees.map(e=><option key={e.id} value={e.id}>{e.name} · {e.empCode}</option>)}</select></label>
      <Button variant="outline" disabled={history.isFetching} onClick={()=>history.refetch()}>{dt("Refresh")}</Button>
    </div>
    <p className="text-sm text-slate-500">{dt("See what changed and when. Open “View changes” for the previous and new values. Times use Bangkok time. Older records may not identify the person who made the change.")}</p>
    {history.isPending&&<p>{dt("Loading history…")}</p>}
    {history.error&&<p role="alert" className="text-red-700">{history.error.message}</p>}
    {history.data?.pages.flatMap(p=>p.events).map(event=><article key={event.id} className="border rounded-lg p-3 space-y-2">
      <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{dt(activity(event))}</h3><time className="text-sm">{new Date(event.changedAt).toLocaleString(language==='th'?'th-TH':'en-GB',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}  {dt("· Bangkok")}</time></div>
      <p className="text-sm text-slate-600"><strong>{dt("By:")}</strong> {event.actor}{event.entity==='leave_requests'&&<>  {dt("· Request #")}{event.recordId}</>}</p>
      <p className="font-medium text-slate-700">{event.employeeName||dt("Employee")}{event.department?` · ${event.department}`:''}</p>
      {event.entity==='leave_requests'&&(event.after??event.before)?.leave_type!=null&&<p className="text-sm text-slate-500">{dt(show((event.after??event.before)?.leave_type))}  {dt("leave ·")} {show((event.after??event.before)?.leave_days)}  {dt("day(s) ·")} {show((event.after??event.before)?.selected_dates||(event.after??event.before)?.start_date)}</p>}
      {event.entity==='leave_quotas'&&<p className="text-sm text-slate-500">{dt("Allowance for")} {show((event.after??event.before)?.year)}</p>}
      {(event.action==='reject'||event.action==='reject cancellation')&&<p className="text-sm rounded-lg bg-rose-50 text-rose-900 p-3 whitespace-pre-wrap wrap-break-word"><strong>{dt("Rejection reason:")}</strong> {show(event.after?.rejection_reason||event.after?.decision_reason||dt('No reason provided'))}</p>}
      <details><summary className="text-sm font-semibold text-sky-700 cursor-pointer py-2">{dt("View changes (")}{changedFields(event).length})</summary>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left"><th>{dt("What changed")}</th><th>{dt("Previous")}</th><th>{dt("Now")}</th></tr></thead><tbody>{changedFields(event).map(key=><tr key={key} className="border-t"><th className="text-left p-1 font-medium">{dt(labels[key]??key.replace(/_/g,' '))}</th><td className="p-1 whitespace-pre-wrap wrap-break-word">{["status","leave_type","half_day_period"].includes(key) ? dt(showField(key,event.before?.[key])) : showField(key,event.before?.[key])}</td><td className="p-1 whitespace-pre-wrap wrap-break-word">{["status","leave_type","half_day_period"].includes(key) ? dt(showField(key,event.after?.[key])) : showField(key,event.after?.[key])}</td></tr>)}</tbody></table></div></details>
      {event.canRestore&&<Button variant="outline" disabled={undo.isPending} onClick={()=>{if(window.confirm(dt("Restore this entire leave request to its previous status? Its dates will count against the leave balance again.")))undo.mutate(event);}}>{dt("Undo cancellation")}</Button>}
    </article>)}
    {history.data?.pages[0].events.length===0&&<p>{dt("No recorded changes for this selection.")}</p>}
    {history.hasNextPage&&<Button variant="outline" disabled={history.isFetchingNextPage} onClick={()=>history.fetchNextPage()}>{dt("Load older changes")}</Button>}
  </section>;
}
