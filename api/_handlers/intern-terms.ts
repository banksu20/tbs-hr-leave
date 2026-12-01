import type {VercelRequest,VercelResponse} from '../_lib/platform.js';
import {z} from 'zod';import {isPlainDate} from '../_lib/date.js';import {json} from '../_lib/http.js';
import {dashboardSession,tokenHash,sameOrigin} from '../_lib/dashboardAuth.js';import {n8nPost} from '../_lib/n8nClient.js';
const schema=z.object({userId:z.string().min(1),startDate:z.string().refine(isPlainDate),endDate:z.string().refine(isPlainDate)}).refine(b=>b.endDate>=b.startDate);
const allowanceDays=z.number().min(0).max(365).multipleOf(0.25).nullable();
const allowanceSchema=z.object({userId:z.string().min(1),action:z.literal('allowance'),annualTotal:allowanceDays,sickTotal:allowanceDays,personalTotal:allowanceDays}).strict();
const supervisorSchema=z.object({userId:z.string().min(1),supervisorIds:z.array(z.string().min(1).max(100)).max(10)}).strict();
export default async function handler(req:VercelRequest,res:VercelResponse){res.setHeader('Cache-Control','no-store');try{
 if(!await dashboardSession(req))return json(res,401,{error:'Sign in required'});
 let payload:Record<string,unknown>={action:'list',sessionHash:tokenHash(req)};
 if(req.method==='POST'){if(!sameOrigin(req))return json(res,403,{error:'Access denied'});const a=allowanceSchema.safeParse(req.body);const s=supervisorSchema.safeParse(req.body);if(a.success)payload={...payload,...a.data};else if((req.body as {action?:unknown})?.action==='allowance')return json(res,422,{error:'Use nonnegative quarter days.'});else if(s.success)payload={...payload,...s.data,action:'supervisor'};else{const b=schema.safeParse(req.body);if(!b.success)return json(res,422,{error:'Choose valid start and end dates. The end date must be on or after the start date.'});payload={...payload,...b.data,action:'save'};}}else if(req.method!=='GET')return json(res,405,{error:'Method not allowed'});
 const r=await n8nPost('employee-cancellations',{operation:'intern-terms',payload});return json(res,200,Array.isArray(r)?r[0]:r);
 }catch(e){return json(res,Number((e as {status?:number}).status)||503,{error:(e as Error).message});}}
