import {createRoot} from 'react-dom/client';
import ReimbursementForm from '../../src/components/ceo/ReimbursementForm';
import {LanguageProvider} from '../../src/hooks/useLanguage';
import {reimbursementPdfBase64} from '../../src/lib/reimbursementPdf';
import type {FormRoute,TravelFormData} from '../../src/lib/hrAdmin';
import '../../src/index.css';
const realFetch=window.fetch.bind(window);
const office={lat:13.737014,lng:100.610969};
const routes:FormRoute[]=[
 {id:21,date:'2026-11-10',mode:'car',startFrom:'office',km:24.8,amount:173.6,
  stops:[{id:1,seq:1,clientName:'Siam Paragon',lat:13.7466,lng:100.5347},{id:2,seq:2,clientName:'Central World',lat:13.7466,lng:100.5393}],
  points:[{kind:'start_office',stopId:null,...office},{kind:'arrive',stopId:1,lat:13.7464,lng:100.5349},{kind:'arrive',stopId:2,lat:13.7467,lng:100.5395},{kind:'return_office',stopId:null,...office}]},
 {id:22,date:'2026-11-18',mode:'car',startFrom:'home',km:9.6,amount:67.2,
  stops:[{id:3,seq:1,clientName:'Mega Bangna',lat:13.6467,lng:100.68}],
  points:[{kind:'start_home',stopId:null,lat:13.6905,lng:100.6493},{kind:'arrive',stopId:3,lat:13.6469,lng:100.6797}]},
];
const data:TravelFormData={month:'2026-11',userId:'ploy',code:'TBS-091',saved:null,payeeMissing:false,mailTo:'acc***@tbs-marketing.com',lastEmail:null,routes,
 form:{formDate:'2026-12-01',nameTh:'พลอย ดีมาก',nameEn:'Ploy Deemak',idNo:'1234567890123',position:'Sales Executive',department:'Sale',bank:'กสิกรไทย',account:'1234567890',approver:'',from:'2026-11-10',to:'2026-11-18',
  rows:[
   {date:'2026-11-10',detail:'ค่าเดินทาง รถยนต์ 24.8 กม. · Siam Paragon, Central World',amount:173.6,remark:''},
   {date:'2026-11-10',detail:'ค่าจอดรถ / Parking · Siam Paragon',amount:60,remark:'หลักฐาน #1'},
   {date:'2026-11-10',detail:'ค่าทางด่วน / Toll',amount:50,remark:'หลักฐาน #2'},
   {date:'2026-11-18',detail:'ค่าเดินทาง รถยนต์ 9.6 กม. · Mega Bangna',amount:67.2,remark:''},
   {date:'2026-11-18',detail:'ค่าจอดรถ / Parking · Mega Bangna',amount:20,remark:'หลักฐาน #3'},
  ]},
 evidence:[
  {n:1,id:'r1',mime:'image/png',kind:'parking',date:'2026-11-10',amount:60,merchant:'Siam Paragon',tripId:21,needsOriginal:true,originalReceivedAt:null},
  {n:2,id:'r2',mime:'image/png',kind:'toll',date:'2026-11-10',amount:50,merchant:null,tripId:21,needsOriginal:true,originalReceivedAt:null,proofs:[{id:'p1',mime:'image/png'}]},
  {n:3,id:'r3',mime:'image/png',kind:'parking',date:'2026-11-18',amount:20,merchant:'Mega Bangna',tripId:22,needsOriginal:true,originalReceivedAt:null},
 ]};
const receipt=async(label:string)=>{const c=document.createElement('canvas');c.width=360;c.height=520;const g=c.getContext('2d')!;g.fillStyle='#fff';g.fillRect(0,0,360,520);g.fillStyle='#111';g.font='bold 22px Arial';g.fillText('RECEIPT',120,50);g.font='18px Arial';g.fillText(label,30,120);g.fillText('Sample only',30,160);return new Promise<Blob>(r=>c.toBlob(b=>r(b!),'image/png'));};
window.fetch=async(input,init)=>{
 const u=String(input instanceof Request?input.url:input);
 if(u.includes('/api/hr-admin?view=form'))return new Response(JSON.stringify({ok:true,...data}),{headers:{'Content-Type':'application/json'}});
 if(u.includes('/api/hr-admin?view=receipt')){const id=new URL(u,location.href).searchParams.get('id');return new Response(await receipt(id==='p1'?'Bank slip ฿50':id==='r2'?'Toll ฿50':id==='r3'?'Parking ฿20':'Parking ฿60'),{headers:{'Content-Type':'image/png'}});}
 if(u.endsWith('/api/hr-admin')&&init?.body){const b=JSON.parse(String(init.body));if(b.action==='route-map'){const img=await realFetch(b.points[0].lat===13.6905?'/design/maps/route-22.jpg':'/design/maps/route-21.jpg').then(r=>r.ok?r.blob():null);if(!img)return new Response(JSON.stringify({error:'no map'}),{status:503});const d=await new Promise<string>(r=>{const f=new FileReader();f.onload=()=>r(String(f.result));f.readAsDataURL(img);});return new Response(JSON.stringify({ok:true,image:d}),{headers:{'Content-Type':'application/json'}});}}
 return realFetch(input,init);
};
(window as unknown as {makePdf:()=>Promise<string>}).makePdf=()=>reimbursementPdfBase64(data.form,data.evidence,'2026-11',routes);
createRoot(document.getElementById('root')!).render(<LanguageProvider><ReimbursementForm month="2026-11" userId="ploy" onClose={()=>undefined}/></LanguageProvider>);
