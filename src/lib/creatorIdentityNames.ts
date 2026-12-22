// Verified per-advertiser identity names, browser-local. Never infer names from advertiser or campaign titles.
type NameRecord={name:string;verifiedAt:string};
type Entry={settings?:{accountName:string|null;identityId?:string|null}};
const storageKey=(advertiserId:string)=>"wb-creator-identity-names-v1:"+advertiserId;
export function validCreatorName(name:string|null|undefined):string|null{
 const n=name?.trim();
 return n&&!/^\d+$/.test(n)&&!/^[-—]+$/.test(n)?n:null;
}
function read(id:string):Record<string,NameRecord>{
 try {const x:unknown=JSON.parse(localStorage.getItem(storageKey(id))??"{}");return x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,NameRecord>:{};}
 catch{return {};}
}
export function saveVerifiedCreatorName(advertiserId:string,identityId:string,name:string){
 const n=validCreatorName(name);
 if(!advertiserId||!/^\d{10,24}$/.test(identityId)||!n)throw Error("กรุณาระบุ Identity ID และชื่อ TikTok Account ที่ตรวจสอบแล้ว");
 const current=read(advertiserId);
 current[identityId]={name:n,verifiedAt:new Date().toISOString()};
 localStorage.setItem(storageKey(advertiserId),JSON.stringify(current));
}
export function resolveCreatorNames<T extends Entry>(advertiserId:string,rows:T[],stored:Record<string,NameRecord>=read(advertiserId)):T[]{
 const observed=new Map<string,Set<string>>();
 for(const {settings:s} of rows){const id=s?.identityId,n=validCreatorName(s?.accountName);if(id&&n){const set=observed.get(id)??new Set();set.add(n);observed.set(id,set);}}
 return rows.map(r=>{
   const s=r.settings,id=s?.identityId;
   if(!s||!id||validCreatorName(s.accountName))return r;
   const known=observed.get(id);
   const source=known?.size===1?[...known][0]:known?.size?null:validCreatorName(stored[id]?.name);
   return {...r,settings:{...s,accountName:source??null}};
 });
}
