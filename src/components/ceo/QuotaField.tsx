import {useEffect,useState} from 'react';

export default function QuotaField({label,value,onSave}:{label:string;value:number|null|undefined;onSave:(next:number)=>void}){
 const [draft,setDraft]=useState(value===null||value===undefined?'':String(value));
 useEffect(()=>{setDraft(value===null||value===undefined?'':String(value));},[value]);
 const commit=()=>{const parsed=Number(draft);if(!draft.trim()||Number.isNaN(parsed)||parsed<0){setDraft(value===null||value===undefined?'':String(value));return;}if(parsed!==(value??0))onSave(parsed);};
 return <label className="text-sm text-slate-600">{label}<input type="number" min={0} step={0.5} inputMode="decimal" className="block border rounded-lg p-2 mt-1 w-24 text-slate-900 font-semibold" value={draft} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/></label>;
}
