export const mapsReady=()=>!!import.meta.env.VITE_GOOGLE_MAPS_KEY||import.meta.env.DEV;

export function decodeLine(s:string){
 const out:{lat:number;lng:number}[]=[];let i=0,lat=0,lng=0;
 while(i<s.length){
  for(const k of [0,1]){
   let shift=0,v=0,b:number;
   do{b=s.charCodeAt(i++)-63;v|=(b&31)<<shift;shift+=5;}while(b>=32&&i<s.length);
   const d=v&1?~(v>>1):v>>1;
   if(k===0)lat+=d;else lng+=d;
  }
  out.push({lat:lat/1e5,lng:lng/1e5});
 }
 return out;
}
