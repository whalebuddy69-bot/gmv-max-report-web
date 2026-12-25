import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Navigate} from "react-router-dom";
import {z} from "zod";
import {Bell,CircleAlert,CircleDollarSign,CreditCard,RefreshCw,ShieldCheck,Wallet} from "lucide-react";
import {http,request} from "@/api/client";
import {fetchPerformanceAccounts} from "@/api/performance";
import {useAuthStore} from "@/store/authStore";
import {useBudgetEmailAlerts,type BudgetEmailAlert} from "@/hooks/useBudgetEmailAlerts";
import {BudgetEmailAlertCell} from "@/components/customers/BudgetEmailAlertCell";
import "./billing.css";
const snapshotSchema=z.discriminatedUnion("status",[
 z.object({status:z.literal("available"),checkedAt:z.string(),currency:z.string().nullable(),availableBalance:z.number().nullable(),remainingSpend:z.number().nullable(),maxSpend:z.number().nullable()}),
 z.object({status:z.literal("not_returned"),checkedAt:z.string(),ownerOutsidePilot:z.boolean()}),
 z.object({status:z.literal("not_tested"),checkedAt:z.null()})
]);
const auditStates={available:"ผลตรวจย้อนหลัง: อ่านยอดได้",no_amounts:"พบรายการ แต่ไม่มียอด",permission_denied:"ไม่มีสิทธิ์อ่าน Billing",retry_needed:"ต้องตรวจซ้ำ",not_returned:"TikTok ไม่คืนรายการ"} as const;
const auditSchema=z.object({checkedAt:z.string().nullable(),rows:z.array(z.object({id:z.string(),status:z.enum(["available","no_amounts","permission_denied","retry_needed","not_returned"]),owner:z.enum(["unknown","agency","other"])}))});
type AuditRow=z.infer<typeof auditSchema>["rows"][number];
type Account={id:string;name:string};
const categories=[
 {kind:"budget_exhausted",label:"วงเงินเต็ม",tone:"red"},
 {kind:"budget_90",label:"วงเงินใกล้เต็ม (90%)",tone:"amber"},
 {kind:"balance_exhausted",label:"เงินเติมหมด",tone:"red"},
 {kind:"balance_low",label:"เงินใกล้หมด",tone:"amber"},
 {kind:"payment_failed",label:"ชำระเงินไม่สำเร็จ",tone:"red"}
] as const;
const stamp=(v:string|null|undefined)=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",dateStyle:"short",timeStyle:"short"}):"—";
const money=(n:number|null|undefined,c:string|null|undefined)=>n==null?"—":new Intl.NumberFormat("th-TH",c?{style:"currency",currency:c}:{maximumFractionDigits:2}).format(n);
export function BillingPage(){
 const isAdmin=useAuthStore(s=>s.user?.role==="admin");
 return isAdmin?<BillingContent/>:<Navigate to="/" replace/>;
}
function BillingRow({account,audit,alert,emailStale,financeEnabled,checkedAt,checking,setChecking,userId}:{account:Account;audit?:AuditRow;alert?:BudgetEmailAlert;emailStale:boolean;financeEnabled:boolean;checkedAt:string|null|undefined;checking:string|null;setChecking:(id:string|null)=>void;userId:number}){
 const state=useQuery({queryKey:["billing-pilot",userId,account.id],queryFn:({signal})=>request(snapshotSchema,"Billing",()=>http.get("/performance/billing-pilot",{signal,params:{advertiserId:account.id}})),enabled:false,retry:false});
 const result=state.isError||!financeEnabled?undefined:state.data;
 const real=result?.status==="available"?result:undefined;
 const hasAmounts=real&&(real.availableBalance!=null||real.remainingSpend!=null||real.maxSpend!=null);
 const status=state.isFetching?"กำลังตรวจ…":state.isError?"ตรวจยอดไม่สำเร็จ":hasAmounts?"อ่านยอดจริงได้":real?"ไม่คืนจำนวนเงิน":result?.status==="not_returned"?"TikTok ไม่คืนรายการ":result?.status==="not_tested"?"ยังไม่เปิดทดสอบ":!financeEnabled?"ยังไม่เชื่อม Billing":audit?auditStates[audit.status]:"ยังไม่ตรวจยอด";
 const progress=real?.maxSpend&&real.remainingSpend!=null&&real.remainingSpend<=real.maxSpend?Math.max(0,Math.min(100,100*(1-real.remainingSpend/real.maxSpend))):null;
 return <tr><th scope="row"><div>{account.name}</div><small>{account.id}</small></th><td><span className="wb-billing-pill" data-state={hasAmounts?"available":"unknown"}>{status}</span><small>{real?"ตรวจเมื่อ "+stamp(real.checkedAt):audit&&checkedAt?"ผลสิทธิ์เมื่อ "+stamp(checkedAt):""}</small></td><td><strong>{money(real?.availableBalance,real?.currency)}</strong></td><td><strong>{money(real?.remainingSpend,real?.currency)}</strong>{progress!==null&&<progress value={progress} max={100}/>}</td><td>{money(real?.maxSpend,real?.currency)}</td><td>{alert?<BudgetEmailAlertCell alert={alert} stale={emailStale}/>:<span>{emailStale?"ยังไม่ยืนยัน":"ไม่พบอีเมลแจ้งเตือน"}</span>}</td><td>ยังไม่ยืนยัน</td><td><button type="button" className="wb-billing-row-check" disabled={!financeEnabled||checking!==null} onClick={async()=>{setChecking(account.id);try{await state.refetch()}finally{setChecking(null)}}}>{state.isFetching?"กำลังตรวจ":"ตรวจยอด"}</button></td></tr>;
}
function BillingContent(){
 const userId=useAuthStore(s=>s.user?.id??0);
 const [scope,setScope]=useState("all"),[search,setSearch]=useState(""),[checking,setChecking]=useState<string|null>(null);
 const coverage=useQuery({queryKey:["billing-coverage",userId],queryFn:({signal})=>request(auditSchema,"Billing Coverage",()=>http.get("/performance/billing-coverage",{signal})),retry:false});
 const directory=useQuery({queryKey:["performance","accounts"],queryFn:({signal})=>fetchPerformanceAccounts(signal),retry:false});
 const accounts=[...new Map((directory.data??[]).map(row=>[row.id,row])).values()];
 const auditById=new Map((coverage.data?.rows??[]).map(row=>[row.id,row]));
 const email=useBudgetEmailAlerts(userId,accounts.map(row=>row.id),true);
 const emailStale=email.isError||email.data?.status!=="available"||!email.data?.syncedAt||!Number.isFinite(Date.parse(email.data.syncedAt))||Date.now()-Date.parse(email.data.syncedAt)>7200000;
 const events=email.data?.alerts??[];
 const selectedKind=categories.find(c=>c.kind===scope)?.kind;
 const alertById=new Map<string,BudgetEmailAlert>();
 for(const event of events){if(selectedKind&&event.kind!==selectedKind)continue;const old=alertById.get(event.advertiserId);if(!old||Date.parse(event.receivedAt)>Date.parse(old.receivedAt))alertById.set(event.advertiserId,event);}
 const categoryCount=(kind:string)=>new Set(events.filter(e=>e.kind===kind&&accounts.some(a=>a.id===e.advertiserId)).map(e=>e.advertiserId)).size;
 const alertCount=new Set(events.filter(e=>accounts.some(a=>a.id===e.advertiserId)).map(e=>e.advertiserId)).size;
 const readable=accounts.filter(row=>auditById.get(row.id)?.status==="available").length;
 const priority=(id:string)=>{const a=alertById.get(id);return a?(a.kind==="budget_exhausted"||a.kind==="balance_exhausted"||a.kind==="payment_failed"?0:1):2;};
 const q=search.toLowerCase().trim();
 const shown=accounts.filter(row=>(scope==="all"||((scope==="alerts"||selectedKind)?alertById.has(row.id):auditById.get(row.id)?.status!=="available"))&&(row.name.toLowerCase().includes(q)||row.id.includes(q))).sort((a,b)=>priority(a.id)-priority(b.id)||a.name.localeCompare(b.name,"th"));
 return <div className="wb-billing"><div className="wb-billing-grid wb-billing-overview">
 <header className="wb-billing-hero"><div><span className="wb-billing-kicker"><CircleDollarSign size={16}/> TIKTOK ADS · FINANCE</span><h1>Billing &amp; Alerts</h1><p>ดูสถานะการเงินทุกบัญชีที่เข้าถึงได้ในหน้าเดียว ไม่ต้องเลือกบัญชีก่อน</p></div><div className="wb-billing-badges"><span><ShieldCheck size={15}/> อ่านอย่างเดียว</span><span><Bell size={15}/> แจ้งเตือนจากอีเมล</span></div></header>
 <section className="wb-billing-cards" aria-label="ภาพรวม Billing"><button type="button" aria-pressed={scope==="all"} onClick={()=>{setScope("all");setSearch("")}} className="wb-billing-panel wb-billing-kpi"><CreditCard size={21}/><h2>บัญชีทั้งหมด</h2><strong>{directory.isSuccess?accounts.length:"—"}</strong><p>บัญชีที่เว็บเข้าถึงได้ · กดดูทั้งหมด</p></button><button type="button" aria-pressed={scope==="alerts"} onClick={()=>{setScope("alerts");setSearch("")}} className="wb-billing-panel wb-billing-kpi"><Bell size={21}/><h2>มีอีเมลแจ้งเตือน</h2><strong className="wb-billing-alert-count">{email.data?.status==="available"?alertCount:"—"}</strong><p>{emailStale?"ยังไม่ยืนยันความสดของข้อมูล":"อีเมล 24 ชั่วโมงล่าสุด · กดดูรายการ"}</p></button><article className="wb-billing-panel"><Wallet size={21}/><h2>ผลตรวจสิทธิ์อ่านยอด</h2><strong>{coverage.isSuccess&&coverage.data?.checkedAt?readable:"—"}</strong><p>{coverage.isSuccess&&coverage.data?.checkedAt?"ผลย้อนหลัง · "+stamp(coverage.data.checkedAt):"ยังไม่มีผลตรวจสิทธิ์ที่ใช้งานได้"}</p></article></section>
 <section className="wb-billing-panel" aria-label="ประเภทอีเมลแจ้งเตือน"><h2>ประเภทอีเมลแจ้งเตือน · 24 ชั่วโมงล่าสุด</h2><div className="wb-billing-category-filters">{categories.map(c=><button key={c.kind} type="button" className="wb-billing-category" data-tone={c.tone} aria-pressed={scope===c.kind} onClick={()=>{setScope(c.kind);setSearch("")}}><span>{c.label}</span><strong>{email.data?.status==="available"?categoryCount(c.kind):"—"}</strong></button>)}</div><p>นับบัญชีที่ได้รับอีเมลแต่ละประเภท ไม่ใช่ยอดสด · อีเมลระดับ Business Center ที่ไม่มี Ad Account ID จะไม่ถูกนำไปผูกกับบัญชี · เงินเติมและการชำระเงินต้องมีอีเมลยืนยันเฉพาะบัญชีก่อน</p></section>
 {!coverage.isSuccess&&<div className="wb-billing-status" role="status"><CircleAlert size={21}/><div><strong>{coverage.isFetching?"กำลังตรวจการเชื่อมต่อ Billing":"ยังไม่มีการเชื่อม Billing ที่อ่านยอดจริงได้"}</strong><p>แสดงบัญชีและอีเมลที่ได้รับได้ แต่ยอดเงินที่ยังไม่ทราบจะแสดง — ไม่ใช่ศูนย์</p></div></div>}
 <section className="wb-billing-panel wb-billing-audit" aria-label="Billing ทุกบัญชี"><div className="wb-billing-control"><div><h2>Billing Accounts</h2><p>{directory.isFetching?"กำลังโหลดรายชื่อ…":directory.isError?"โหลดรายชื่อไม่สำเร็จ":"แสดง "+shown.length+" / "+accounts.length+" บัญชี · แจ้งเตือนขึ้นก่อน"}</p><p>{email.data?.syncedAt?"อีเมล TikTok · ซิงก์ล่าสุด "+stamp(email.data.syncedAt)+(emailStale?" · ข้อมูลยังไม่ยืนยัน":""):"ยังไม่มีข้อมูลซิงก์อีเมล"}</p></div><div className="wb-billing-actions"><input aria-label="ค้นหาบัญชี Billing" value={search} onChange={e=>setSearch(e.target.value)} placeholder="ค้นหาชื่อหรือ ID"/><select aria-label="กรอง Billing" value={scope} onChange={e=>setScope(e.target.value)}><option value="all">ทุกบัญชี</option><option value="alerts">มีอีเมลแจ้งเตือน</option><option value="access">ยังไม่ยืนยันสิทธิ์อ่านยอด</option>{categories.map(c=><option key={c.kind} value={c.kind}>{c.label}</option>)}</select><button type="button" disabled={directory.isFetching||coverage.isFetching||email.isFetching} onClick={()=>{void directory.refetch();void coverage.refetch();if(accounts.length)void email.refetch()}}><RefreshCw size={16}/> รีเฟรชรายการ</button></div></div>
 <div className="wb-billing-audit-table wb-billing-accounts-table"><table aria-label="รายการ Billing ทุกบัญชี"><thead><tr><th>บัญชีโฆษณา</th><th>สถานะข้อมูล Billing</th><th>เงินคงเหลือ</th><th>วงเงินคงเหลือ</th><th>เพดานใช้จ่าย</th><th>แจ้งเตือนล่าสุด</th><th>การชำระเงิน</th><th>ตรวจละเอียด</th></tr></thead><tbody>{shown.map(account=><BillingRow key={account.id} userId={userId} account={account} audit={auditById.get(account.id)} alert={alertById.get(account.id)} emailStale={emailStale} financeEnabled={coverage.isSuccess} checkedAt={coverage.data?.checkedAt} checking={checking} setChecking={setChecking}/>)}</tbody></table>{!shown.length&&<p className="wb-billing-empty-row">{directory.isFetching?"กำลังโหลด":directory.isError?"ลองรีเฟรชรายชื่ออีกครั้ง":"ไม่พบบัญชีที่ตรงกับตัวกรอง"}</p>}</div><p>อีเมลบอกเหตุการณ์ ณ เวลาที่ได้รับ ไม่ยืนยันยอดสด · ไม่มีอีเมลไม่ได้หมายความว่า Billing ปกติ · ตรวจยอดรายบัญชีเมื่อกดเท่านั้น</p></section></div></div>;
}
