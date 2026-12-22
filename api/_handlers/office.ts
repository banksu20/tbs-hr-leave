import type {VercelRequest,VercelResponse} from '../_lib/platform.js';import {z} from 'zod';
import {headerValue,json} from '../_lib/http.js';import {verifyLineIdentity} from '../_lib/lineIdentity.js';import {n8nPost} from '../_lib/n8nClient.js';
const photo=z.string().min(1000).max(2900000).regex(/^\/9j\/[A-Za-z0-9+/]*={0,2}$/);
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('in'),photo}),
 z.object({action:z.literal('out'),photo}),
 z.object({action:z.literal('consent')}),
]);
type Out={ok?:boolean;statusCode?:number;error?:string};
const clientIp=(req:VercelRequest)=>String(headerValue(req,'x-forwarded-for')??'').split(',')[0].trim().slice(0,64);
const call=async(operation:string,payload:Record<string,unknown>)=>{const r=await n8nPost('employee-cancellations',{operation,payload});return (Array.isArray(r)?r[0]:r) as Out|undefined;};

export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','no-store');
 let accountId:string;
 try{accountId=await verifyLineIdentity(headerValue(req,'authorization'));}catch{return json(res,401,{error:'Please sign in through LINE.'});}
 const ip=clientIp(req);
 try{
  let out:Out|undefined;
  if(req.method==='GET')out=await call('office-state',{accountId,ip});
  else if(req.method==='POST'){
   const p=schema.safeParse(req.body);if(!p.success)return json(res,422,{error:'Check the details and try again.'});
   const {action,...rest}=p.data;
   out=await call(`office-${action}`,{...rest,accountId,ip});
  }else return json(res,405,{error:'Method not allowed'});
  if(!out||out.ok!==true)return json(res,Number(out?.statusCode)||503,out??{error:'Service unavailable'});
  return json(res,200,out);
 }catch(e){return json(res,Number((e as {status?:number}).status)||503,{error:(e as Error).message||'Service unavailable'});}
}
