import {useEffect,useRef,useState} from "react";
import {customerFocusKey,normalizeCustomerFocus,readCustomerFocus,writeCustomerFocus} from "@/lib/customerFocus";
import {useQuery} from "@tanstack/react-query";
import {z} from "zod";
import {ApiError,http,request} from "@/api/client";
import {customerActivityQueryKey,isCustomerActivityRange} from "@/lib/customerActivity";
import {useBangkokToday} from "@/lib/bangkokClock";
const row=z.object({id:z.string(),name:z.string(),status:z.string().nullable().optional(),spend:z.number().nullable(),basicSpend:z.number().nullable().optional(),gmvSpend:z.number().nullable().optional(),currency:z.string().nullable(),complete:z.boolean(),reason:z.string().nullable().optional()});
const schema=z.object({accountRows:z.array(row),businessAccountCount:z.number(),fetchedAt:z.string(),range:z.object({from:z.string(),to:z.string()})});
export type ActivityAccount=z.infer<typeof row>;
const focusEvent="wb-customer-focus-changed";
function browserStorage(){try{return window.localStorage;}catch{return undefined;}}
export function useCustomerFocus(userId:number|undefined){
 const [state,setState]=useState(()=>({userId,...readCustomerFocus(browserStorage(),userId)}));
 const latest=useRef(state);
 useEffect(()=>{
  const sync=()=>{
   const loaded=readCustomerFocus(browserStorage(),userId);
   const next={userId,ids:!loaded.saved&&latest.current.userId===userId?latest.current.ids:loaded.ids,saved:loaded.saved};
   latest.current=next;setState(next);
  };
  const onStorage=(e:StorageEvent)=>{if(e.key===null||(userId!=null&&e.key===customerFocusKey(userId)))sync();};
  sync();window.addEventListener(focusEvent,sync);window.addEventListener("storage",onStorage);
  return()=>{window.removeEventListener(focusEvent,sync);window.removeEventListener("storage",onStorage);};
 },[userId]);
 const focused=state.userId===userId?state.ids:[];
 const saved=state.userId===userId&&state.saved;
 const setFocused=(update:(old:string[])=>string[])=>{
  if(userId==null)return;
  const current=latest.current.userId===userId?latest.current:undefined;
  const stored=readCustomerFocus(browserStorage(),userId);
  const ids=normalizeCustomerFocus(update(current&&!current.saved?current.ids:stored.saved?stored.ids:current?.ids??[]));
  const persisted=writeCustomerFocus(browserStorage(),userId,ids);
  const next={userId,ids,saved:persisted};latest.current=next;setState(next);
  if(persisted)window.dispatchEvent(new Event(focusEvent));
 };
 return {focused,setFocused,saved};
}
export function useCustomerActivity(userId:number|undefined,enabled:boolean){
 const today=useBangkokToday();
 const q=useQuery({queryKey:customerActivityQueryKey(userId,today),queryFn:async({signal})=>{
  const data=await request(schema,"Today's Ad Spending",()=>http.get("/shop-insights/business-overview",{signal,timeout:180000,params:{from:today,to:today,fresh:"1"}}));
  if(!isCustomerActivityRange(data.range,today))throw new ApiError("ช่วงวันที่รายงานไม่ตรงกับวันนี้",{code:"REPORT_DATE_MISMATCH"});
  return data;
 },placeholderData:undefined,enabled:userId!=null&&enabled,staleTime:300000,refetchInterval:enabled?300000:false,refetchIntervalInBackground:false,retry:false});
 return {today,q};
}
