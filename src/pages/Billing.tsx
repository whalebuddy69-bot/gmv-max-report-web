import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { z } from "zod";
import { Bell, CircleAlert, CircleDollarSign, CreditCard, Gauge, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { http, request } from "@/api/client";
import { fetchPerformanceAccounts } from "@/api/performance";
import { useAuthStore } from "@/store/authStore";
import "./billing.css";

const snapshotSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("available"), checkedAt: z.string(), currency: z.string().nullable(),
    availableBalance: z.number().nullable(), remainingSpend: z.number().nullable(), maxSpend: z.number().nullable() }),
  z.object({ status: z.literal("not_returned"), checkedAt: z.string(), ownerOutsidePilot: z.boolean() }),
  z.object({ status: z.literal("not_tested"), checkedAt: z.null() }),
]);
const auditStates = {
  available:"อ่านยอดได้", no_amounts:"พบรายการ แต่ไม่มียอด", permission_denied:"Business Center ที่ลองปฏิเสธสิทธิ์",
  retry_needed:"ตรวจซ้ำอีกครั้ง", not_returned:"TikTok ไม่คืนรายการ",
} as const;
const auditSchema=z.object({checkedAt:z.string().nullable(),rows:z.array(z.object({
  id:z.string(),status:z.enum(["available","no_amounts","permission_denied","retry_needed","not_returned"]),
  owner:z.enum(["unknown","agency","other"]),
}))});
const scenarios = [
  { title:"เงินใกล้หมด", icon:Wallet, copy:"เทียบยอดเงินที่ใช้ได้จริงกับเกณฑ์ของบัญชี" },
  { title:"ใกล้ถึงเพดานใช้จ่าย", icon:Gauge, copy:"ดูวงเงินใช้จ่ายคงเหลือ ไม่ใช่วงเงินบัตรหรือยอดเรียกเก็บอัตโนมัติ" },
  { title:"ชำระเงินไม่สำเร็จ", icon:CreditCard, copy:"แจ้งเมื่อ TikTok ยืนยันว่าธุรกรรมล้มเหลวเท่านั้น" },
];

export function BillingPage() {
  const isAdmin=useAuthStore(state=>state.user?.role==="admin");
  return isAdmin ? <BillingContent /> : <Navigate to="/" replace />;
}
function BillingContent() {
  const [selected,setSelected]=useState("");
  const [scope,setScope]=useState<"all"|"issues"|"available">("all");
  const [search,setSearch]=useState("");
  const coverage=useQuery({queryKey:["billing-coverage"],queryFn:({signal})=>request(auditSchema,"Billing Coverage",()=>http.get("/performance/billing-coverage",{signal})),retry:false});
  const audit=coverage.data?.rows??[];
  const readable=audit.filter(row=>row.status==="available").length;
  const directory=useQuery({queryKey:["performance","accounts"],queryFn:({signal})=>fetchPerformanceAccounts(signal),retry:false});
  const valid=Boolean(directory.data?.some(row=>row.id===selected));
  const state=useQuery({queryKey:["billing-pilot",selected],queryFn:({signal})=>request(snapshotSchema,"Billing",()=>http.get("/performance/billing-pilot",{signal,params:{advertiserId:selected}})),enabled:valid,retry:false,staleTime:60_000});
  const result=state.data;
  const real=result?.status==="available"?result:null;
  const account=directory.data?.find(row=>row.id===selected);
  const names=new Map((directory.data??[]).map(row=>[row.id,row.name]));
  const filtered=audit.filter(row=>(scope==="all"||(scope==="available"?row.status==="available":row.status!=="available"))&&
    ((names.get(row.id)??"").toLowerCase().includes(search.toLowerCase().trim())||row.id.includes(search.trim())));
  const label=state.isFetching?"กำลังตรวจจาก TikTok":state.isError?"ตรวจข้อมูลไม่ได้":real?"อ่านข้อมูลจริงได้":result?.status==="not_returned"?"TikTok ไม่คืนข้อมูลบัญชีนี้":result?.status==="not_tested"?"ยังไม่เปิดทดสอบบัญชีนี้":"รอเลือกบัญชี";
  const stamp=result?.checkedAt?new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(new Date(result.checkedAt)):null;
  function money(n:number|null|undefined){
    if(n==null)return "—";
    return new Intl.NumberFormat("th-TH",real?.currency?{style:"currency",currency:real.currency}:{maximumFractionDigits:2}).format(n);
  }
  const progress=real?.maxSpend&&real.remainingSpend!=null&&real.remainingSpend<=real.maxSpend
    ? Math.max(0,Math.min(100,100*(1-real.remainingSpend/real.maxSpend))):null;
  return <div className="wb-billing"><div className="wb-billing-grid">
    <header className="wb-billing-hero">
      <div><span className="wb-billing-kicker"><CircleDollarSign size={16}/> TIKTOK ADS · FINANCE</span>
        <h1>Billing &amp; Alerts</h1><p>ดูเงินคงเหลือ เพดานใช้จ่าย และสถานะการชำระเงินแยกตามบัญชีโฆษณา</p></div>
      <div className="wb-billing-badges"><span><ShieldCheck size={15}/> อ่านอย่างเดียว</span><span><Bell size={15}/> ยังไม่เปิดแจ้งเตือน</span></div>
    </header>
    <section className="wb-billing-panel wb-billing-control" aria-label="เลือกบัญชี">
      <div><h2>บัญชีโฆษณา</h2><p>เลือกบัญชีเพื่อดูสถานะจาก TikTok</p></div>
      <div className="wb-billing-actions"><label><span className="sr-only">บัญชี Billing</span><select value={valid?selected:""} onChange={e=>setSelected(e.target.value)}>
        <option value="" disabled>{directory.isError?"โหลดรายชื่อไม่ได้":"เลือกบัญชี"}</option>
        {(directory.data??[]).map(row=><option value={row.id} key={row.id}>{row.name}</option>)}
      </select></label><button type="button" disabled={!valid||state.isFetching} onClick={()=>void state.refetch()}><RefreshCw size={16}/> ตรวจอีกครั้ง</button></div>
    </section>
    <div className="wb-billing-status" role="status" data-live={Boolean(real&&!state.isError)}>
      {real&&!state.isError?<ShieldCheck size={21}/>:<CircleAlert size={21}/>}<div><strong>{label}</strong>
        <p>{state.isError?"ลองตรวจอีกครั้ง หากยังไม่สำเร็จให้ตรวจสิทธิ์ Finance ของ Business Center":result?.status==="not_returned"
          ? (result.ownerOutsidePilot?"บัญชีนี้อยู่คนละ Business Center กับที่ใช้ทดสอบ ให้ตรวจสิทธิ์ Finance ของฝั่งที่ดูแล Billing":"รายการว่าง ไม่ได้แปลว่ายอดเป็นศูนย์ ให้ตรวจ Business Center ที่ดูแล Billing และสิทธิ์ Finance")
          :result?.status==="not_tested"?"เปิดรายชื่อไว้ให้เลือก แต่ยังไม่อ่านข้อมูลการเงินของบัญชีนี้":real?`ข้อมูลจริงของ ${account?.name??"บัญชีที่เลือก"}${stamp?" · ตรวจเมื่อ "+stamp+" (ไทย)":""}`:"กำลังโหลดรายชื่อบัญชี"}</p></div>
    </div>
    <section className="wb-billing-cards" aria-label="ข้อมูลการเงินจริง">
      <article className="wb-billing-panel"><Wallet size={21}/><h2>เงินคงเหลือที่ใช้ได้</h2><strong>{money(real?.availableBalance)}</strong><p>ยอดที่ TikTok ระบุว่าใช้จ่ายได้</p></article>
      <article className="wb-billing-panel"><Gauge size={21}/><h2>ใช้จ่ายได้อีกก่อนถึงเพดาน</h2><strong>{money(real?.remainingSpend)}</strong>
        {progress!==null&&<progress value={progress} max={100} aria-label="สัดส่วนใช้จ่ายถึงเพดาน"/>}<p>{real?.maxSpend?"เพดาน "+money(real.maxSpend):"แสดงเมื่อ TikTok คืนวงเงินคงเหลือ"}</p></article>
      <article className="wb-billing-panel"><CreditCard size={21}/><h2>สถานะการชำระเงิน</h2><strong className="wb-billing-empty">ยังไม่ยืนยัน</strong><p>ยังไม่ได้เชื่อมข้อมูลธุรกรรมล้มเหลวหรือใบแจ้งหนี้</p></article>
    </section>
    <section className="wb-billing-panel wb-billing-audit" aria-label="ผลตรวจทุกบัญชี">
      <div className="wb-billing-control"><div><h2>ผลตรวจรายบัญชี</h2><p>{audit.length ? `ตรวจแล้ว ${audit.length} บัญชี · อ่านยอดได้ ${readable} · ต้องตรวจเพิ่ม ${audit.length-readable}` : (coverage.isError ? "โหลดผลตรวจไม่สำเร็จ" : "ยังไม่มีผลตรวจรอบรวม")}</p></div>
        <div className="wb-billing-actions"><label><span className="sr-only">ค้นหาบัญชีในผลตรวจ</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ค้นหาบัญชีหรือเลขบัญชี" /></label>
        <label><span className="sr-only">กรองสถานะ Billing</span><select value={scope} onChange={e=>setScope(e.target.value as typeof scope)}><option value="all">ทุกสถานะ</option><option value="issues">ต้องตรวจเพิ่ม</option><option value="available">อ่านยอดได้</option></select></label></div>
      </div>
      {audit.length>0&&<div className="wb-billing-audit-table"><table aria-label="ผลตรวจ Billing ทุกบัญชี"><thead><tr><th>บัญชีโฆษณา</th><th>สถานะ</th><th>Business Center เจ้าของบัญชี</th></tr></thead><tbody>
        {filtered.map(row=><tr key={row.id}><td><button type="button" onClick={()=>{setSelected(row.id);document.querySelector(".wb-billing-control")?.scrollIntoView({block:"start"});}}>{names.get(row.id)??row.id}</button></td><td><span data-state={row.status}>{auditStates[row.status]}</span></td><td>{row.owner==="agency"?"WhaleBuddy":row.owner==="other"?"Business Center อื่น":"TikTok ไม่ระบุ"}</td></tr>)}
      </tbody></table>{!filtered.length&&<p>ไม่พบบัญชีที่ตรงกับตัวกรอง</p>}</div>}
      {audit.length>0&&<p>ผลเป็นของ Business Center ที่ตรวจเท่านั้น · “ไม่คืนรายการ” ไม่ใช่ยอดศูนย์</p>}
    </section>
    <section className="wb-billing-panel wb-billing-rules"><div className="wb-billing-control"><div><h2>เงื่อนไขที่จะแจ้งเตือน</h2><p>ยังไม่ส่งแจ้งเตือนจริง</p></div><a href="/billing-preview.html" target="_blank" rel="noreferrer">ลองตัวอย่างแจ้งเตือน ↗</a></div>
      <ul>{scenarios.map(({title,icon:Icon,copy})=><li key={title}><Icon size={18}/><div><strong>{title}</strong><p>{copy}</p></div></li>)}</ul>
    </section>
  </div></div>;
}
