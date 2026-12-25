import {useQuery} from "@tanstack/react-query";
import {z} from "zod";
import {http,request} from "@/api/client";
const alert=z.object({advertiserId:z.string(),kind:z.enum(["budget_90","budget_exhausted","balance_low","balance_exhausted","payment_failed"]),receivedAt:z.string()});
const schema=z.object({status:z.enum(["available","not_configured","unavailable"]),syncedAt:z.string().nullable(),alerts:z.array(alert)});
export type BudgetEmailAlert=z.infer<typeof alert>;
export function useBudgetEmailAlerts(userId:number,focused:string[],byKind=false){
 const ids=[...new Set(focused)].filter(id=>/^\d{16,24}$/.test(id)).sort();
 return useQuery({
  queryKey:["watchlist-email-alerts",userId,ids,byKind],
  queryFn:({signal})=>request(schema,"อีเมลแจ้งเตือน TikTok",()=>http.get("/performance/email-budget-alerts",{signal,params:{ids:ids.join(","),byKind:byKind?"1":undefined}})),
  enabled:ids.length>0,retry:false,staleTime:60_000,refetchInterval:60_000,refetchIntervalInBackground:false,refetchOnWindowFocus:true,
 });
}
