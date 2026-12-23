import {useEffect,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {z} from "zod";
import {ApiError,http,request} from "@/api/client";
import {customerActivityQueryKey,isCustomerActivityRange} from "@/lib/customerActivity";
import {useBangkokToday} from "@/lib/bangkokClock";
const row=z.object({id:z.string(),name:z.string(),spend:z.number().nullable(),basicSpend:z.number().nullable().optional(),gmvSpend:z.number().nullable().optional(),currency:z.string().nullable(),complete:z.boolean(),reason:z.string().nullable().optional()});
const schema=z.object({accountRows:z.array(row),businessAccountCount:z.number(),fetchedAt:z.string(),range:z.object({from:z.string(),to:z.string()})});
export type ActivityAccount=z.infer<typeof row>;
const focusKey=(userId:number|undefined)=>`wb-customer-focus-v1:${userId??"none"}`;
const focusEvent="wb-customer-focus-changed";
function loadFocus(key:string):string[]{try{const v:unknown=JSON.parse(localStorage.getItem(key)??"[]");return Array.isArray(v)?v.filter((id):id is string=>typeof id==="string"&&/^\d{1,24}$/.test(id)):[];}catch{return [];}}
export function useCustomerFocus(userId:number|undefined){
 const key=focusKey(userId);const [state,setState]=useState(()=>({key,ids:loadFocus(key)}));
 useEffect(()=>{const sync=()=>setState({key,ids:loadFocus(key)});sync();window.addEventListener(focusEvent,sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener(focusEvent,sync);window.removeEventListener("storage",sync);};},[key]);
 const focused=state.key===key?state.ids:[];
 const setFocused=(update:(old:string[])=>string[])=>{if(userId==null)return;const ids=update(focused);try{localStorage.setItem(key,JSON.stringify(ids));window.dispatchEvent(new Event(focusEvent));}catch{}setState({key,ids});};
 return {focused,setFocused};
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
