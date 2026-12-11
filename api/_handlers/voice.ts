import type {VercelRequest,VercelResponse} from '../_lib/platform.js';import {z} from 'zod';
import {headerValue,json} from '../_lib/http.js';import {verifyLineIdentity} from '../_lib/lineIdentity.js';import {n8nPost} from '../_lib/n8nClient.js';
const score=z.array(z.number().int().min(1).max(5)).length(3);
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('send'),body:z.string().trim().min(3).max(2000)}),
 z.object({action:z.literal('seen')}),
 z.object({action:z.literal('thank'),toUserId:z.string().min(1).max(64),note:z.string().trim().min(3).max(300)}),
 z.object({action:z.literal('answer'),roundId:z.number().int().positive(),x:score,y:score}),
]);
type Out={ok?:boolean;statusCode?:number;error?:string};
const call=async(operation:string,payload:Record<string,unknown>)=>{const r=await n8nPost('employee-cancellations',{operation,payload});return (Array.isArray(r)?r[0]:r) as Out|undefined;};

export default async function handler(req:VercelRequest,res:VercelResponse){
 res.setHeader('Cache-Control','no-store');
 let accountId:string;
 try{accountId=await verifyLineIdentity(headerValue(req,'authorization'));}catch{return json(res,401,{error:'Please sign in through LINE.'});}
 try{
  let out:Out|undefined;
  if(req.method==='GET')out=await call('voice-state',{accountId});
  else if(req.method==='POST'){
   const p=schema.safeParse(req.body);if(!p.success)return json(res,422,{error:'Check the details and try again.'});
   const {action,...rest}=p.data;
   out=await call(`voice-${action}`,{...rest,accountId});
  }else return json(res,405,{error:'Method not allowed'});
  if(!out||out.ok!==true)return json(res,Number(out?.statusCode)||503,out??{error:'Service unavailable'});
  return json(res,200,out);
 }catch(e){return json(res,Number((e as {status?:number}).status)||503,{error:(e as Error).message||'Service unavailable'});}
}
