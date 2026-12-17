import type {VercelRequest,VercelResponse} from '../_lib/platform.js';import {z} from 'zod';
import {headerValue,json} from '../_lib/http.js';import {verifyLineIdentity} from '../_lib/lineIdentity.js';import {n8nPost} from '../_lib/n8nClient.js';
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('consent')}),
 z.object({action:z.literal('withdraw')}),
 z.object({action:z.literal('bigfive'),answers:z.record(z.string().regex(/^\d{1,2}$/),z.number().int().min(1).max(5))}),
 z.object({action:z.literal('oejts'),answers:z.record(z.string().regex(/^\d{1,2}$/),z.number().int().min(1).max(5))}),
 z.object({action:z.literal('via'),top5:z.array(z.string().regex(/^[a-z_]{2,30}$/)).length(5)}),
]);
type Out={ok?:boolean;statusCode?:number;error?:string};
const call=async(operation:string,payload:Record<string,unknown>)=>{const r=await n8nPost('employee-cancellations',{operation,payload});return (Array.isArray(r)?r[0]:r) as Out|undefined;};

export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','no-store');
 let accountId:string;
 try{accountId=await verifyLineIdentity(headerValue(req,'authorization'));}catch{return json(res,401,{error:'Please sign in through LINE.'});}
 try{
  let out:Out|undefined;
  if(req.method==='GET')out=await call('assess-state',{accountId});
  else if(req.method==='POST'){
   const p=schema.safeParse(req.body);if(!p.success)return json(res,422,{error:'Check the details and try again.'});
   const {action,...rest}=p.data;
   out=await call(`assess-${action}`,{...rest,accountId});
  }else return json(res,405,{error:'Method not allowed'});
  if(!out||out.ok!==true)return json(res,Number(out?.statusCode)||503,out??{error:'Service unavailable'});
  return json(res,200,out);
 }catch(e){return json(res,Number((e as {status?:number}).status)||503,{error:(e as Error).message||'Service unavailable'});}
}
