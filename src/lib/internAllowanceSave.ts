export type InternQuotaPatch={annualTotal?:number|null;sickTotal?:number|null;personalTotal?:number|null};
export type InternOverrides={annual_total?:number|null;sick_total?:number|null;personal_total?:number|null};

export async function saveInternAllowance(userId:string,current:InternOverrides|undefined,patch:InternQuotaPatch){
 const body={userId,action:'allowance',annualTotal:current?.annual_total??null,sickTotal:current?.sick_total??null,personalTotal:current?.personal_total??null,...patch};
 const r=await fetch('/api/intern-terms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),b=await r.json();
 if(!r.ok||b.ok===false)throw Error(b.error||'Could not save allowances');
}
