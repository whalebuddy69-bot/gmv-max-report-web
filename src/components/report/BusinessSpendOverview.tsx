import {useQuery} from "@tanstack/react-query";
import {z} from "zod";
import {http,request,toApiError} from "@/api/client";
import {businessOverviewRange,type BusinessPeriod} from "@/lib/businessOverviewRange";
const schema=z.object({active:z.number(),statusChecked:z.number(),spendChecked:z.number(),gaps:z.object({noRows:z.number(),missingCurrency:z.number(),invalidReport:z.number(),requestError:z.number()}),authorized:z.number(),businessAccountCount:z.number(),spend:z.array(z.object({currency:z.string(),total:z.number()})),fetchedAt:z.string(),range:z.object({from:z.string(),to:z.string()})});
const count=new Intl.NumberFormat("en-US");
const amount=(n:number,currency:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency,maximumFractionDigits:2}).format(n);
export function BusinessSpendOverview({period,onPeriodChange}:{period:BusinessPeriod;onPeriodChange:(p:BusinessPeriod)=>void}){
 const range=businessOverviewRange(period);const enabled=true;
 const q=useQuery({queryKey:["shop-insights-business-overview",range],queryFn:({signal})=>request(schema,"Business Center overview",()=>http.get("/shop-insights/business-overview",{signal,timeout:180000,params:range})),enabled,staleTime:300000,refetchInterval:300000,refetchIntervalInBackground:false,retry:false});
 const d=q.data;
 return <section className="wsi-panel wsi-business-overview" aria-label="WhaleBuddy Business Overview">
 <div className="wsi-business-heading"><div><strong>WHALEBUDDY · BUSINESS CENTER</strong><h2>ภาพรวมบัญชีโฆษณา</h2><p>ยอดค่าโฆษณา {range.from} ถึง {range.to} · ไม่บวก GMV Max ซ้ำ</p></div><button type="button" className="wsi-button" disabled={!enabled||q.isFetching} onClick={()=>void q.refetch()}>{q.isFetching?"กำลังอ่านข้อมูล…":"รีเฟรช"}</button></div>
 <div className="wsi-toggle" aria-label="Business overview date range" style={{margin:"12px 0"}}>{([{value:"month",label:"This Month"},{value:"threeMonths",label:"3 Months"}] as const).map(p=><button type="button" key={p.value} className={period===p.value?"on":""} aria-pressed={period===p.value} onClick={()=>onPeriodChange(p.value)}>{p.label}</button>)}</div>
 <div className="wsi-business-kpis"><article><span>Active Ad Accounts</span><strong>{d&&d.statusChecked>0?count.format(d.active):"—"}</strong><small>สถานะล่าสุดที่บัญชีได้รับอนุมัติ (ไม่ใช่สถานะย้อนหลังหรือจำนวนบัญชีที่กำลังส่งแอด)</small><small>{d?"อ่านสถานะได้ "+d.statusChecked+"/"+d.businessAccountCount+" บัญชี":"รอข้อมูลจาก TikTok"}</small></article>
 <article><span>Ads Manager Spend · {d&&d.spendChecked<d.businessAccountCount?"รวมเฉพาะที่อ่านได้":"ยอดรวมตามช่วงวันที่"}</span>{d&&d.spend.length?d.spend.map(s=><strong key={s.currency}>{amount(s.total,s.currency)} {s.currency}</strong>):<strong>—</strong>}<small>{d?"อ่านยอดได้ "+d.spendChecked+"/"+d.businessAccountCount+" บัญชี · แยกสกุลเงิน":"รอข้อมูลจาก TikTok"}</small></article></div>
 {q.isError&&<p className="wsi-warn" role="alert">รีเฟรชข้อมูลไม่สำเร็จ: {toApiError(q.error).message}{d?" · แสดงข้อมูลจากรอบที่อ่านสำเร็จล่าสุด":""}</p>}
 {d&&(d.authorized<d.businessAccountCount||d.statusChecked<d.businessAccountCount||d.spendChecked<d.businessAccountCount)&&<p className="wsi-warn">สิทธิ์ MCP: {d.authorized}/{d.businessAccountCount} บัญชี · สถานะ: {d.statusChecked}/{d.businessAccountCount} · Spend: {d.spendChecked}/{d.businessAccountCount} บัญชี · {d.gaps.noRows} ไม่มีแถวรายงาน, {d.gaps.requestError} ดึงไม่สำเร็จ, {d.gaps.missingCurrency} ไม่ทราบสกุลเงิน, {d.gaps.invalidReport} รายงานไม่ครบ · ไม่แทนค่าที่ขาดด้วยศูนย์</p>}
 <p className="wsi-business-stamp">รีเฟรชอัตโนมัติทุก 5 นาทีเมื่อเปิดหน้านี้{d?" · อ่านล่าสุด "+new Date(d.fetchedAt).toLocaleString("th-TH"):""}</p></section>;
}
