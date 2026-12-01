export const KBANK='กสิกรไทย';
export const banks:[string,string][]=[[KBANK,'Kasikorn Bank (KBank)']];
export const bankEn=(th:string)=>banks.find(b=>b[0]===th)?.[1]??th;
export const accountText=(v:string)=>{const d=v.replace(/\D/g,'');return d.length===10?`${d.slice(0,3)}-${d.slice(3,4)}-${d.slice(4,9)}-${d.slice(9)}`:v;};
