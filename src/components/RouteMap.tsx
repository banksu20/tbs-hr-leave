/// <reference types="google.maps" />
import {useEffect,useMemo,useRef,useState} from 'react';
import {decodeLine} from '@/lib/routeLine';

const KEY=import.meta.env.VITE_GOOGLE_MAPS_KEY as string|undefined;
let loading:Promise<void>|null=null;
function loadMaps(){
 if(window.google?.maps)return Promise.resolve();
 loading??=new Promise<void>((ok,fail)=>{
  const cb='__tbsMapsReady';
  (window as unknown as Record<string,()=>void>)[cb]=()=>ok();
  const s=document.createElement('script');
  s.src=`https://maps.googleapis.com/maps/api/js?${KEY?`key=${encodeURIComponent(KEY)}&`:''}v=weekly&language=th&region=TH&callback=${cb}`;
  s.async=true;s.onerror=()=>{loading=null;fail(new Error('maps'));};
  document.head.appendChild(s);
 });
 return loading;
}

const style=(on:boolean):google.maps.PolylineOptions=>on?{strokeColor:'#0284c7',strokeOpacity:1,strokeWeight:7,zIndex:2}:{strokeColor:'#64748b',strokeOpacity:0.7,strokeWeight:5,zIndex:1};

export default function RouteMap({lines,value,onChange}:{lines:(string|undefined)[];value:number;onChange:(i:number)=>void}){
 const box=useRef<HTMLDivElement>(null),map=useRef<google.maps.Map|null>(null),drawn=useRef<google.maps.Polyline[]>([]),pins=useRef<google.maps.Marker[]>([]),hits=useRef<google.maps.Polyline[]>([]),pick=useRef(value),choose=useRef(onChange);
 pick.current=value;choose.current=onChange;
 const [failed,setFailed]=useState(false);
 const key=JSON.stringify(lines);
 const paths=useMemo(()=>(JSON.parse(key) as (string|null)[]).map(l=>l?decodeLine(l):[]),[key]);
 useEffect(()=>{
  let gone=false;
  loadMaps().then(()=>{
   if(gone||!box.current)return;
   map.current??=new google.maps.Map(box.current,{disableDefaultUI:true,zoomControl:true,gestureHandling:'greedy',clickableIcons:false});
   [...drawn.current,...hits.current].forEach(p=>p.setMap(null));pins.current.forEach(p=>p.setMap(null));
   const bounds=new google.maps.LatLngBounds();
   drawn.current=paths.map((path,i)=>{path.forEach(p=>bounds.extend(p));const line=new google.maps.Polyline({map:map.current!,path,...style(i===pick.current)});line.addListener('click',()=>choose.current(i));return line;});
   hits.current=paths.map((path,i)=>{const hit=new google.maps.Polyline({map:map.current!,path,strokeOpacity:0.01,strokeWeight:28,zIndex:3});hit.addListener('click',()=>choose.current(i));return hit;});
   const all=paths.find(p=>p.length>1);
   if(all){
    pins.current=[all[0],all[all.length-1]].map((position,i)=>new google.maps.Marker({map:map.current,position,label:{text:i?'B':'A',color:'#fff',fontWeight:'700'}}));
    map.current.fitBounds(bounds,24);
   }
  }).catch(()=>setFailed(true));
  return ()=>{gone=true;};
 },[paths]);
 useEffect(()=>{
  drawn.current.forEach((line,i)=>line.setOptions(style(i===value)));
 });
 if(failed||!paths.some(p=>p.length>1))return null;
 return <div ref={box} className="h-56 w-full overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200"/>;
}
