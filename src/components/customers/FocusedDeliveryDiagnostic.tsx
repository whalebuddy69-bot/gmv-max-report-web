import {useQuery} from "@tanstack/react-query";
import {z} from "zod";
import {http,request} from "@/api/client";
import {activityStatus} from "@/lib/customerActivity";
import type {ActivityAccount} from "@/hooks/useCustomerActivity";

const schema=z.object({
 advertiserId:z.string(),checkedAt:z.string(),
 findings:z.array(z.object({source:z.string(),code:z.string(),label:z.string(),count:z.number()})),
 scans:z.array(z.object({source:z.string(),status:z.enum(["checked","partial","unavailable","not_enabled"]),count:z.number()})),
});
const accountStatus:Record<string,string> = {
 STATUS_DISABLE:"บัญชีถูกปิดใช้งาน",
 STATUS_PENDING_CONFIRM:"บัญชีรอการยืนยัน",
 STATUS_PENDING_VERIFIED:"บัญชีรอตรวจสอบ",
 STATUS_CONFIRM_FAIL:"บัญชีไม่ผ่านการยืนยัน",
 STATUS_CONFIRM_FAIL_END:"บัญชีไม่ผ่านการยืนยัน",
};
export function FocusedDeliveryDiagnostic({row,userId,stale,checking,onChecking}:{row:ActivityAccount;userId:number;stale:boolean;checking:string|null;onChecking:(id:string|null)=>void}){
 const q=useQuery({
  queryKey:["ad-active-delivery-diagnostic",userId,row.id],
  queryFn:async({signal})=>{
   const data=await request(schema,"ตรวจสาเหตุ Inactive",()=>http.get("/performance/delivery-diagnostics",{params:{advertiserId:row.id},signal,timeout:80_000}));
   if(data.advertiserId!==row.id)throw Error("Account scope mismatch");
   return data;
  },enabled:false,retry:false,staleTime:300_000,refetchOnWindowFocus:false,
 });
 const active=activityStatus(row);
 if(active!=="inactive"||stale)return <span className="wb-customer-note">{stale?"รอข้อมูลใหม่":"—"}</span>;
 const result=q.data;
 const reason=row.status?accountStatus[row.status]:undefined;
 const incomplete=result?.scans.filter(s=>s.status!=="checked");
 return <div className="min-w-44 max-w-72 space-y-1 text-left text-xs">
  {reason&&<div className="font-semibold text-red-700">{reason} · สถานะบัญชี</div>}
  {result&&<>
   <ul className="space-y-0.5">{result.findings.map(f=><li key={f.source+f.code}><strong className={f.code==="PAUSED"?"text-slate-600":"text-amber-800"}>{f.label}{f.source!=="Billing"?` (${f.count})`:""}</strong> <small>{f.source}</small></li>)}</ul>
   {!result.findings.length&&!reason&&<div>ยังไม่พบสาเหตุที่ยืนยันได้</div>}
   {incomplete?.length?<div className="text-amber-800">ตรวจไม่ครบ: {incomplete.map(s=>s.source+(s.status==="not_enabled"?" (ยังไม่ได้เชื่อม)":"")).join(", ")}</div>:null}
   <div className="text-muted-foreground">ตรวจ {new Date(result.checkedAt).toLocaleTimeString("th-TH",{timeZone:"Asia/Bangkok",hour:"2-digit",minute:"2-digit"})} · ข้อค้นพบไม่ใช่ข้อสรุปทุกแคมเปญ</div>
  </>}
  {q.isError&&<div role="alert" className="text-amber-800">ตรวจไม่ได้ตอนนี้ ไม่ได้แปลว่าเงินหมด</div>}
  <button type="button" disabled={checking!==null||q.isFetching} className="rounded-md border border-border px-2 py-1 text-primary hover:bg-secondary disabled:opacity-50" onClick={async()=>{onChecking(row.id);try{await q.refetch();}finally{onChecking(null);}}}>{q.isFetching?"กำลังตรวจ…":result?"ตรวจอีกครั้ง":"ตรวจสาเหตุ"}</button>
 </div>;
}
