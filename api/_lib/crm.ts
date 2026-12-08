import {N8N_BASE} from './n8nClient.js';
import {webhookSecret} from './webhookSecret.js';
export class CrmError extends Error {constructor(public status:number,message:string){super(message);}}
export interface CrmQuote {number:string;status:string}
export interface CrmClient {leadId:number|null;name:string;company:string;quotations:CrmQuote[]}
export interface CrmPerson {email:string;name:string;nickname:string}
const TIMEOUT=Number(process.env.CRM_TIMEOUT_MS||12000);

async function crm<T>(op:'clients'|'quotation',payload:Record<string,unknown>):Promise<T>{
 const secret=webhookSecret();
 if(!secret)throw new CrmError(503,'The CRM link is not set up yet. Please tell HR.');
 const c=new AbortController();const t=setTimeout(()=>c.abort(),TIMEOUT);
 let r:Response;
 try{r=await fetch(`${N8N_BASE}/webhook/crm`,{method:'POST',headers:{'Content-Type':'application/json','ngrok-skip-browser-warning':'true','x-ceo-webhook-secret':secret},body:JSON.stringify({op,payload}),signal:c.signal});}
 catch{throw new CrmError(503,'The CRM is not available right now. Please try again.');}
 finally{clearTimeout(t);}
 const raw=await r.json().catch(()=>null) as unknown;
 const out=(Array.isArray(raw)?raw[0]:raw) as (T&{success?:boolean;error?:string})|null;
 if(r.status===404&&out&&out.success===false)throw new CrmError(404,'You do not have a CRM account yet. Ask the CRM admin to add your work email.');
 if(r.status===403)throw new CrmError(403,'This client belongs to someone else in the CRM.');
 if(r.status===401||r.status===404)throw new CrmError(503,'The CRM link is not set up yet. Please tell HR.');
 if(!r.ok||!out?.success)throw new CrmError(503,'The CRM is not available right now. Please try again.');
 return out;
}

export const crmClients=(who:CrmPerson,query:string)=>crm<{clients:CrmClient[]}>('clients',{...who,query}).then(r=>r.clients);
export const crmQuotation=(who:CrmPerson,b:{leadId?:number;clientName:string;companyName?:string;requestKey:string})=>crm<{quotationNumber:string}>('quotation',{...who,...b}).then(r=>r.quotationNumber);
