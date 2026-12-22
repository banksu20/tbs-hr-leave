import type {VercelRequest,VercelResponse} from '../_lib/platform.js';import {z} from 'zod';
import {headerValue,json} from '../_lib/http.js';import {verifyLineIdentity} from '../_lib/lineIdentity.js';import {n8nPost} from '../_lib/n8nClient.js';
const fix={lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),accuracy:z.number().min(0).max(100000).optional()};
const photo=z.string().min(1000).max(2900000).regex(/^\/9j\/[A-Za-z0-9+/]*={0,2}$/);
const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const id=z.number().int().positive();
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('in'),...fix,photo}),
 z.object({action:z.literal('out'),...fix,photo}),
 z.object({action:z.literal('fix'),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),in:time,out:time,shiftId:id.optional(),reason:z.string().trim().min(3).max(500)}),
 z.object({action:z.literal('fix-cancel'),id}),
 z.object({action:z.literal('consent')}),
 z.object({action:z.literal('failed'),for:z.enum(['in','out']),stage:z.enum(['photo','location','saving','reload']),reason:z.string().trim().max(300).optional()}),
]);
type Out={ok?:boolean;statusCode?:number;error?:string};
const call=async(operation:string,payload:Record<string,unknown>)=>{const r=await n8nPost('employee-cancellations',{operation,payload});return (Array.isArray(r)?r[0]:r) as Out|undefined;};
const punchOf=(body:unknown)=>{const a=(body as {action?:unknown})?.action;return a==='in'||a==='out'?a:null;};
const logFailure=(accountId:string,body:unknown,status:number,reason:unknown)=>{const a=punchOf(body);if(!a)return Promise.resolve();return call('attendance-failed',{accountId,for:a,stage:'server',status,reason:String(reason??'').slice(0,300)}).then(()=>undefined,()=>undefined);};

export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','no-store');
 let accountId:string;
 try{accountId=await verifyLineIdentity(headerValue(req,'authorization'));}catch{return json(res,401,{error:'Please sign in through LINE.'});}
 try{
  let out:Out|undefined;
  if(req.method==='GET')out=await call('attendance-state',{accountId});
  else if(req.method==='POST'){
   const p=schema.safeParse(req.body);if(!p.success){await logFailure(accountId,req.body,422,[...new Set(p.error.issues.map(i=>i.path.join('.')))].join(','));return json(res,422,{error:'Check the details and try again.'});}
   const {action,...rest}=p.data;
   out=await call(`attendance-${action}`,{...rest,accountId});
  }else return json(res,405,{error:'Method not allowed'});
  if(!out||out.ok!==true){const status=Number(out?.statusCode)||503;if(req.method==='POST')await logFailure(accountId,req.body,status,out?.error);return json(res,status,out??{error:'Service unavailable'});}
  return json(res,200,out);
 }catch(e){const status=Number((e as {status?:number}).status)||503;if(req.method==='POST')await logFailure(accountId,req.body,status,(e as Error).message);return json(res,status,{error:(e as Error).message||'Service unavailable'});}
}
