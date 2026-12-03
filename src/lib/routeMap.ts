import {routeMapImage,type FormRoute} from '@/lib/hrAdmin';

const T=256;
const px=(lat:number,lng:number,z:number)=>{const s=T*2**z,r=Math.sin(lat*Math.PI/180);return {x:(lng+180)/360*s,y:(0.5-Math.log((1+r)/(1-r))/(4*Math.PI))*s};};
const tile=(z:number,x:number,y:number)=>new Promise<HTMLImageElement|null>(res=>{const n=2**z,i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=()=>res(null);i.src=`https://tile.openstreetmap.org/${z}/${((x%n)+n)%n}/${y}.png`;});

export function routeStops(r:FormRoute){
 const byStop=new Map(r.stops.map(s=>[s.id,s]));
 return r.points.map(p=>({...p,label:p.kind==='arrive'?String(byStop.get(p.stopId??-1)?.seq??''):p.kind==='return_office'?'E':'S'}));
}

const cache=new Map<string,Promise<string>>();
export function routeMap(r:FormRoute,load=routeMapImage){
 const pts=routeStops(r);
 const key=pts.map(p=>`${p.label}:${p.lat},${p.lng}`).join('|');
 if(!cache.has(key))cache.set(key,(pts.length>1?load(pts.map(p=>({lat:p.lat,lng:p.lng,label:p.label}))):Promise.reject(new Error('none'))).catch(()=>{cache.delete(key);return osmMap(r);}));
 return cache.get(key)!;
}

export function routeLink(r:FormRoute){
 const pts=routeStops(r).map(p=>`${p.lat},${p.lng}`);
 if(pts.length<2)return '';
 const q=new URLSearchParams({api:'1',origin:pts[0],destination:pts[pts.length-1],travelmode:'driving'});
 if(pts.length>2)q.set('waypoints',pts.slice(1,-1).join('|'));
 return `https://www.google.com/maps/dir/?${q.toString()}`;
}

async function osmMap(r:FormRoute,W=1000,H=620){
 const pts=routeStops(r);
 const c=document.createElement('canvas');c.width=W;c.height=H;
 const g=c.getContext('2d');if(!g||!pts.length)return '';
 g.fillStyle='#e5e7eb';g.fillRect(0,0,W,H);
 const pad=70;let z=17;
 for(;z>3;z--){const a=pts.map(p=>px(p.lat,p.lng,z)),w=Math.max(...a.map(p=>p.x))-Math.min(...a.map(p=>p.x)),h=Math.max(...a.map(p=>p.y))-Math.min(...a.map(p=>p.y));if(w<=W-2*pad&&h<=H-2*pad)break;}
 const a=pts.map(p=>px(p.lat,p.lng,z));
 const cx=(Math.max(...a.map(p=>p.x))+Math.min(...a.map(p=>p.x)))/2,cy=(Math.max(...a.map(p=>p.y))+Math.min(...a.map(p=>p.y)))/2;
 const ox=cx-W/2,oy=cy-H/2;
 const jobs:Promise<void>[]=[];
 for(let tx=Math.floor(ox/T);tx<=Math.floor((ox+W)/T);tx++)for(let ty=Math.floor(oy/T);ty<=Math.floor((oy+H)/T);ty++){
  if(ty<0||ty>=2**z)continue;
  jobs.push(tile(z,tx,ty).then(i=>{if(i)g.drawImage(i,tx*T-ox,ty*T-oy);}));
 }
 await Promise.all(jobs);
 const xy=a.map(p=>({x:p.x-ox,y:p.y-oy}));
 g.lineJoin='round';g.lineCap='round';
 g.strokeStyle='#ffffff';g.lineWidth=11;g.beginPath();xy.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.stroke();
 g.strokeStyle='#0369a1';g.lineWidth=6;g.stroke();
 const drawn=new Set<string>();
 pts.forEach((p,i)=>{
  const k=`${Math.round(xy[i].x/8)},${Math.round(xy[i].y/8)}`;const shift=drawn.has(k)?22:0;drawn.add(k);
  const x=xy[i].x+shift,y=xy[i].y;
  g.fillStyle=p.label==='S'?'#059669':p.label==='E'?'#0f172a':'#dc2626';
  g.beginPath();g.arc(x,y,17,0,Math.PI*2);g.fill();
  g.strokeStyle='#ffffff';g.lineWidth=3;g.stroke();
  g.fillStyle='#ffffff';g.font='bold 18px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(p.label,x,y+1);
 });
 g.font='13px Arial, sans-serif';const note='© OpenStreetMap contributors';const w=g.measureText(note).width+12;
 g.fillStyle='rgba(255,255,255,0.85)';g.fillRect(W-w,H-20,w,20);g.fillStyle='#334155';g.textAlign='right';g.textBaseline='middle';g.fillText(note,W-6,H-10);
 return c.toDataURL('image/jpeg',0.8);
}
