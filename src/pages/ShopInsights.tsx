import { deltaTone } from "@/lib/deltaTone";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { ArrowDown, ArrowUpDown, ArrowLeft, CalendarDays, Download, Filter, LayoutGrid, Search, Settings2, Store, Users } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { http, request } from "@/api/client";
import { fetchPerformanceAccount, fetchPerformanceStores, fetchPerformanceReport, type DateRange, type PerformanceReport } from "@/api/performance";
import { useAuthStore } from "@/store/authStore";
import {currentBusinessQuarter,type BusinessPeriod} from "@/lib/businessOverviewRange";
import { BusinessSpendOverview } from "@/components/report/BusinessSpendOverview";
import "./shopInsights.css";

const option = z.object({id:z.string().regex(/^\d{1,24}$/),name:z.string(),owner:z.string().nullable(),region:z.string().nullable()});
const directory = z.object({shops:z.array(option),accounts:z.array(option),source:z.literal("TikTok Business Center"),fetchedAt:z.string()});
type Asset=z.infer<typeof option>;
type Scope="product"|"live";
const nav=["Home","CRM","Product","Promotion","Data","GNE","Thunder","Supply Chain","Logistics","Settlement","Ops tool","Config","PM & RD","DBMP"];
const detailTabs=["Overview","Benchmark","ShopTab","Live","Video","Affiliate","Product","GNE","Ads"];
const adsTabs=["GMV Max","Custom Ads","Account list"];
const shopCols=["Total GMV","Non-Affiliate GMV","Non-Affiliate GMV %","Affiliate GMV","Affiliate GMV %","Live GMV","Video GMV","Product GMV Max Revenue","LIVE GMV Max Revenue"];
const sellerCols=["Total GMV","Affiliate GMV","Non-Affiliate GMV","Live GMV","Video GMV","Product Card GMV","Self-Account Live GMV","Product GMV Max Revenue","LIVE GMV Max Revenue"];
const kpis=["Cost","Gross Revenue","ROI","Orders (SKU)","Cost Per Order"];
const kpiKeys=["spend","gmv","roi","orders","cpo"] as const;
const toIso=(d:number)=>new Date(d).toISOString().slice(0,10);
const MS=86400000;
function defaults() {
 const today=Date.parse(new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Bangkok"}));
 return { current:{from:toIso(today-MS*7),to:toIso(today-MS)}, comparison:{from:toIso(today-MS*14),to:toIso(today-MS*8)} };
}
function valid(range:DateRange){const span=(Date.parse(range.to)-Date.parse(range.from))/MS+1;return span>=1&&span<=90;}
function number(n:number|null|undefined,code?:string|null){
 if(n==null||!Number.isFinite(n))return "—";
 return new Intl.NumberFormat("en-US",code?{style:"currency",currency:code}:{maximumFractionDigits:2}).format(n);
}
function metric(values:Record<string,number|null>|undefined,key:(typeof kpiKeys)[number]){
 if(key==="cpo")return values?.spend!=null&&values.orders!=null&&values.orders>0?values.spend/values.orders:null;
 return values?.[key]??null;
}
function delta(v:number|null|undefined,old:number|null|undefined){
 return v!=null&&old!=null&&old>0?(v-old)*100/old:null;
}
function Delta({n}:{n:number|null}){
 const tone=deltaTone(n);
 return <span className={"wsi-delta "+(tone==="negative"?"down":tone==="positive"?"up":"")}>{n==null?"—":(tone==="negative"?"▼ −":tone==="positive"?"▲ +":"= ")+(tone==="neutral"?"0.00":Math.abs(n).toFixed(2))+"%"}</span>;
}
function TabRow({labels,active,onChange,label}:{labels:string[];active:string;onChange:(v:string)=>void;label:string}){
 return <div className="wsi-tabs" aria-label={label}>{labels.map(x=><button key={x} className={active===x?"on":""} aria-pressed={active===x} onClick={()=>onChange(x)}>{x}{x==="GNE"?" ⚠":""}</button>)}</div>;
}
function DateBar({current,comparison,onChange}:{current:DateRange;comparison:DateRange;onChange:(a:DateRange,b:DateRange)=>void}){
 return <div className="wsi-datebar"><label><CalendarDays size={15}/>Date<input aria-label="Date start" type="date" value={current.from} onChange={e=>onChange({...current,from:e.target.value},comparison)}/>–<input aria-label="Date end" type="date" value={current.to} onChange={e=>onChange({...current,to:e.target.value},comparison)}/></label>
 <label><CalendarDays size={15}/>vs. period<input aria-label="Compare start" type="date" value={comparison.from} onChange={e=>onChange(current,{...comparison,from:e.target.value})}/>–<input aria-label="Compare end" type="date" value={comparison.to} onChange={e=>onChange(current,{...comparison,to:e.target.value})}/></label>
 {(!valid(current)||!valid(comparison))&&<strong className="wsi-warn">เลือกช่วงที่ถูกต้อง ไม่เกิน 90 วันต่อช่วง</strong>}</div>;
}
function Avatar({asset}:{asset:Asset}){return <span className="wsi-avatar" style={{background:"#4454ff"}} aria-hidden="true">{Array.from(asset.name).slice(0,2).join("").toUpperCase()}</span>}
function Empty({children}:{children:React.ReactNode}){return <div className="wsi-empty">{children}</div>}
type Reports=Partial<Record<Scope,PerformanceReport>>;
export function ShopInsightsPage(){
 const admin=useAuthStore(s=>s.user?.role==="admin");
 const {shop}=useParams();
 return <div className="wsi">{admin?(shop?<Insights/>:<BusinessAccountsHome/>):<Empty>หน้านี้เปิดสำหรับผู้ดูแลระบบเท่านั้น</Empty>}</div>;
}
function BusinessAccountsHome(){
 const [period,setPeriod]=useState<BusinessPeriod>(()=>currentBusinessQuarter());
 return <section className="wsi-body wsi-detail"><header className="wsi-header"><div><div className="wsi-kicker">WHALEBUDDY / TIKTOK BUSINESS CENTER</div><h1><Users size={25}/>Ad Account Management</h1><p>บัญชีโฆษณาที่อยู่ภายใต้ WhaleBuddy Business Center · ข้อมูลจริงจาก TikTok</p></div></header><BusinessSpendOverview period={period} onPeriodChange={setPeriod} showAllAccounts/></section>;
}
function Insights(){
 const {shop:id}=useParams();
 const [mode,setMode]=useState("Shop View");
 const [businessPeriod,setBusinessPeriod]=useState<BusinessPeriod>(()=>currentBusinessQuarter());
 const [account,setAccount]=useState("");
 const [ranges,setRanges]=useState(defaults);
 const [query,setQuery]=useState("");
 const [region,setRegion]=useState("");
 const [popup,setPopup]=useState("");
 const [selected,setSelected]=useState<string[]>([]);
 const [cols,setCols]=useState([0,1,2,3,4,5,6,7,8]);
 const [sort,setSort]=useState<{key:number;asc:boolean}|null>(null);
 const [size,setSize]=useState(30);
 const [page,setPage]=useState(1);
 const [batchAddress,setBatchAddress]=useState("");
 const [notice,setNotice]=useState("");
 const [tab,setTab]=useState("Ads");
 const [adsTab,setAdsTab]=useState("GMV Max");
 const [kind,setKind]=useState<Scope>("product");
 const [lines,setLines]=useState([0,1]);
 const [usd,setUsd]=useState(false);
 const [presets,setPresets]=useState<Record<string,number[]>>({});
 const [viewName,setViewName]=useState("");
 const {current,comparison}=ranges;
 const list=useQuery({queryKey:["shop-insights-bc"],queryFn:({signal})=>request(directory,"TikTok Business Center",()=>http.get("/shop-insights/directory",{signal})),staleTime:300_000,refetchInterval:300_000,refetchIntervalInBackground:false,retry:false});
 const accountOk=Boolean(list.data?.accounts.some(a=>a.id===account));
 const storeQuery=useQuery({queryKey:["shop-insights-stores",account],queryFn:({signal})=>fetchPerformanceStores(account,signal),enabled:accountOk,staleTime:60_000,retry:false});
 const currencyQuery=useQuery({queryKey:["shop-insights-currency",account],queryFn:({signal})=>fetchPerformanceAccount(account,signal),enabled:accountOk,staleTime:300_000,retry:false});
 const linked=new Set(storeQuery.data?.map(s=>s.id)??[]);
 const sourceCurrency=currencyQuery.data?.currency??null;
 const displayCurrency=usd&&sourceCurrency==="THB"?"USD":sourceCurrency;
 function money(n:number|null|undefined){return number(usd&&sourceCurrency==="THB"&&n!=null?n/33:n,displayCurrency)}
 const allValid=valid(current)&&valid(comparison);
 const reportParams=(storeId:string)=>({advertiserId:account,storeId,current,comparison});
 const address=JSON.stringify([account,current,comparison]);
 const detailQuery=useQuery({
   queryKey:["shop-insights-report",address,id,kind],
   queryFn:({signal})=>fetchPerformanceReport(reportParams(id??""),kind,signal,false,kind==="product"),
   enabled:Boolean(id&&linked.has(id)&&accountOk&&allValid&&tab==="Ads"&&adsTab==="GMV Max"),retry:false,
 });
 const activeBatch=batchAddress===address&&allValid&&accountOk&&!id;
 const batch=useQuery({
  queryKey:["shop-insights-table",address],
  queryFn:async({signal})=>{
   const map:Record<string,Reports>={};
   let unavailable=0;
   for(const shop of list.data?.shops??[]){
    if(!linked.has(shop.id))continue;
    for(const scope of ["product","live"] as const){
     if(signal.aborted)throw new DOMException("Aborted","AbortError");
     try{const report=await fetchPerformanceReport(reportParams(shop.id),scope,signal,false,scope==="product");(map[shop.id]??={})[scope]=report;}
     catch(e){if(signal.aborted)throw e;unavailable++;}
    }
   }
   return {map,unavailable};
  },enabled:activeBatch&&Boolean(storeQuery.data)&&Boolean(list.data),retry:false,
 });
 const d=list.data;
 const shop=d?.shops.find(s=>s.id===id);
 const labels=mode==="Shop View"?shopCols:sellerCols;
 const filtered=(d?.shops??[]).filter(s=>(!region||s.region===region)&&(!query.trim()||query.toLowerCase().split(/[,\s]+/).filter(Boolean).some(q=>[s.name,s.owner,s.id,s.region].join(" ").toLowerCase().includes(q))));
 function value(s:Asset,i:number,prev=false){
  const scope=i===7?"product":i===8?"live":null;
  return scope?(batch.data?.map[s.id]?.[scope]?.[prev?"comparison":"current"].totals.gmv??null):null;
 }
 if(sort) filtered.sort((a,b)=>{const x=value(a,sort.key),y=value(b,sort.key);return x==null&&y==null?a.name.localeCompare(b.name):x==null?1:y==null?-1:(x-y)*(sort.asc?1:-1);});
 const pages=Math.max(1,Math.ceil(filtered.length/size)),p=Math.min(page,pages);
 const rows=filtered.slice((p-1)*size,p*size);
 const all=rows.length>0&&rows.every(r=>selected.includes(r.id));
 const shown=labels.map((_,i)=>i).filter(i=>cols.includes(i));
 const regions=[...new Set(d?.shops.flatMap(s=>s.region?[s.region]:[])??[])];
 const show=(v:string)=>setPopup(prev=>prev===v?"":v);
 function exportCsv(checked:boolean){
  const qs=(x:string)=>'"'+(/^[=@+\-]/.test(x)?"'":"")+x.replace(/"/g,'""')+'"';
  const exportRows=filtered.filter(s=>!checked||selected.includes(s.id));
  if(!exportRows.length){setNotice("ไม่มีแถวให้ส่งออก");return}
  const csv=[["Source","Shop ID","Shop name","Region","Owner BC","Date from","Date to","Currency",...shown.flatMap(i=>[labels[i]??"","Change %"])],
   ...exportRows.map(s=>["TikTok Business Center",s.id,s.name,s.region??"",s.owner??"",current.from,current.to,sourceCurrency??"",...shown.flatMap(i=>{const n=value(s,i),diff=delta(n,value(s,i,true));return [n==null?"":String(n),diff==null?"":diff.toFixed(2)]})])].map(r=>r.map(qs).join(",")).join("\r\n");
  const link=document.createElement("a");link.href=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8"}));link.download="whalebuddy-shop-insights.csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);setPopup("");
 }
 const accountControl=<div className="wsi-bc-picker"><label>บัญชีโฆษณาสำหรับรายงาน <select aria-label="บัญชีโฆษณาสำหรับรายงาน" value={account} onChange={e=>{setAccount(e.target.value);setNotice("");setBatchAddress("")}}><option value="">เลือกบัญชีโฆษณา</option>{d?.accounts.map(x=><option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select></label>{account&&storeQuery.isPending&&<span>กำลังตรวจสิทธิ์รายร้าน…</span>}{account&&storeQuery.isError&&<span className="wsi-warn">ตรวจสิทธิ์ร้านไม่ได้ <button className="wsi-text" onClick={()=>void storeQuery.refetch()}>ลองใหม่</button></span>}{storeQuery.data&&<span>อ่านรายงานได้ {d?.shops.filter(s=>linked.has(s.id)).length??0} ร้านใน Business Center นี้</span>}{sourceCurrency&&<div className="wsi-toggle"><button className={!usd||sourceCurrency!=="THB"?"on":""} onClick={()=>setUsd(false)}>{sourceCurrency} ต้นทาง</button>{sourceCurrency==="THB"&&<button className={usd?"on":""} title="33 THB/USD อัตราคงที่" onClick={()=>setUsd(true)}>USD (33 THB/USD)</button>}</div>}</div>;
 const dateBar=<DateBar current={current} comparison={comparison} onChange={(a,b)=>{setRanges({current:a,comparison:b});setNotice("");setBatchAddress("")}}/>;
 const report=detailQuery.data;
 const pts=report?.current.days.map(x=>({date:x.date,spend:x.values.spend,gmv:x.values.gmv}))??[];
 const dataStamp=list.data?.fetchedAt?new Date(list.data.fetchedAt).toLocaleString("th-TH",{timeZone:"Asia/Bangkok"}):"";
 if(list.isPending)return <>{!id&&<BusinessSpendOverview period={businessPeriod} onPeriodChange={setBusinessPeriod} />}<Empty>กำลังอ่านร้านจาก TikTok Business Center…</Empty></>;
 if(list.isError)return <>{!id&&<BusinessSpendOverview period={businessPeriod} onPeriodChange={setBusinessPeriod} />}<Empty>อ่านรายการจาก TikTok Business Center ไม่สำเร็จ: {list.error.message} <button className="wsi-button" onClick={()=>void list.refetch()}>ลองใหม่</button></Empty></>;
 if(id){
  if(!shop)return <Empty>ไม่พบร้านใน Business Center นี้ <Link to="/shop-insights">กลับหน้ารายชื่อ</Link></Empty>;
  return <section className="wsi-body wsi-detail">
   <header className="wsi-header"><div><div className="wsi-kicker">WHALEBUDDY / TIKTOK BUSINESS CENTER</div><h1><Link to="/shop-insights" aria-label="Back to Shop Management"><ArrowLeft size={22}/></Link>Shop Performance</h1></div></header>
   <div className="wsi-panel wsi-profile"><div className="wsi-profile-main"><Avatar asset={shop}/><div><h2>{shop.name}</h2><div>ภูมิภาค: {shop.region??"—"}　 Shop ID: {shop.id}</div><div>Business Center เจ้าของร้าน: {shop.owner??"—"}</div></div></div><dl><dt>Shop Code</dt><dd>—</dd><dt>Official account</dt><dd>—</dd><dt>Marketing account</dt><dd>—</dd></dl><button className="wsi-button" onClick={()=>show("creators")}><Users size={15}/>Find Collaboration Creator</button>{popup==="creators"&&<div className="wsi-profile-note">ยังไม่มีข้อมูล Creator Marketplace จากการเชื่อมต่อนี้</div>}</div>
   <div className="wsi-panel wsi-detail-panel"><TabRow label="Shop sections" labels={detailTabs} active={tab} onChange={setTab}/><div className="wsi-range">{accountControl}{dateBar}</div>
   {tab==="Ads"?<><div className="wsi-costs">{["Shop Ads Net Cost","GMV Max Net Cost","Custom Ads Net Cost"].map(x=><div key={x}><h3>{x}</h3><strong>—</strong><div>ไม่คืนข้อมูล Net Cost สำหรับร้านนี้</div></div>)}</div>
    <TabRow label="Advertising types" labels={adsTabs} active={adsTab} onChange={setAdsTab}/>
    {adsTab==="GMV Max"?<><div className="wsi-core-head"><h3>GMV Max core metrics</h3><TabRow label="GMV Max scope" labels={["Product GMV Max","LIVE GMV Max"]} active={kind==="product"?"Product GMV Max":"LIVE GMV Max"} onChange={x=>setKind(x==="Product GMV Max"?"product":"live")}/></div>
     {!account?<Empty>เลือกบัญชีโฆษณาที่ผูกกับร้านเพื่อดูผล GMV Max</Empty>:storeQuery.isPending?<Empty>กำลังตรวจสิทธิ์รายร้าน…</Empty>:!linked.has(id)?<Empty>บัญชีที่เลือกยังอ่านรายงานร้านนี้ไม่ได้</Empty>:!allValid?<Empty>ตรวจช่วงวันที่ก่อน</Empty>:detailQuery.isPending?<Empty>กำลังดึงผลจาก TikTok…</Empty>:detailQuery.isError?<Empty>อ่านรายงานไม่ได้: {detailQuery.error.message} <button className="wsi-button" onClick={()=>void detailQuery.refetch()}>ลองใหม่</button></Empty>:null}
     <div className="wsi-core">{kpis.map((name,i)=>{const key=kpiKeys[i]!;const n=metric(report?.current.totals,key),previous=metric(report?.comparison.totals,key);return <button key={name} disabled={i>1} title={name} aria-pressed={lines.includes(i)} className={lines.includes(i)?"on":""} onClick={()=>setLines(prev=>prev.includes(i)?prev.filter(v=>v!==i):[...prev,i])}><span>{name}</span>{i<2&&<span className="wsi-check">{lines.includes(i)?"✓":""}</span>}<strong>{i===0||i===1||i===4?money(n):n==null?"—":i===2?number(n)+"×":number(n)}</strong><small>vs. compare date <Delta n={delta(n,previous)}/></small></button>})}</div>
     {pts.length>0&&lines.length>0&&<div className="wsi-chart"><ResponsiveContainer width="100%" height={285}><LineChart data={pts} margin={{left:10,right:20,top:15,bottom:4}}><CartesianGrid vertical={false} stroke="#e5eaf6"/><XAxis dataKey="date" axisLine={false} tickLine={false} tickFormatter={s=>s.slice(5)}/><Tooltip formatter={(v:number,n:string)=>[money(v),n]}/>{lines.includes(0)&&<Line name="Cost" dataKey="spend" type="monotone" stroke="#0239E8" strokeWidth={3} dot={pts.length===1} isAnimationActive={false}/>} {lines.includes(1)&&<Line name="Gross Revenue" dataKey="gmv" type="monotone" stroke="#27a8b8" strokeWidth={3} dot={pts.length===1} isAnimationActive={false}/>}</LineChart></ResponsiveContainer><p>ผลจริงจาก TikTok GMV Max • แยก Product และ LIVE ไม่รวมเป็นยอดขายทั้งร้าน</p></div>}
     {report&&pts.length===0&&<Empty>TikTok ไม่คืนรายการในช่วงที่เลือก ไม่ถือว่าเป็นยอดศูนย์</Empty>}
    </>:adsTab==="Account list"?<Empty>{account&&linked.has(id)?d?.accounts.find(x=>x.id===account)?.name:"เลือกบัญชีที่เชื่อมกับร้านเพื่อยืนยันสิทธิ์"}</Empty>:<Empty>ตัวเชื่อมเดิมไม่ยืนยัน Custom Ads Net Cost รายร้าน</Empty>}
   </>:<Empty>ยังไม่มีข้อมูล {tab} ระดับร้านจากสิทธิ์ของ MCP ที่เชื่อมอยู่</Empty>}
   </div></section>;
 }
 return <section className="wsi-body wsi-grid-page">
  <aside className="wsi-sidebar"><div className="wsi-side-cap"><LayoutGrid size={15}/>WORKSPACE</div>{nav.map(t=><span key={t} className={t==="CRM"?"active":""}>{t==="CRM"?<Users size={15}/>:<span className="wsi-nav-dot"/>}{t}</span>)}</aside>
  <div className="wsi-work">
   <header className="wsi-header"><div><div className="wsi-kicker">WHALEBUDDY / TIKTOK BUSINESS CENTER</div><h1><Store size={25}/>{mode==="Shop View"?"Shop Management":"Seller Management"}</h1><p>ข้อมูลจริงจาก Business Center • {d?.shops.length??0} ร้าน • {d?.accounts.length??0} บัญชีที่ MCP อ่านได้ • อัปเดต {dataStamp}</p></div><button className="wsi-button" onClick={()=>void list.refetch()} disabled={list.isFetching}>รีเฟรชรายชื่อ</button></header>
   <BusinessSpendOverview period={businessPeriod} onPeriodChange={setBusinessPeriod} />
   <div className="wsi-panel wsi-controls"><div className="wsi-row wsi-top-row"><div className="wsi-toggle" aria-label="View type">{["Seller View","Shop View"].map(x=><button key={x} className={mode===x?"on":""} onClick={()=>{setMode(x);setPopup("")}}>{x}</button>)}</div>
    <div className="wsi-mini-actions"><button className="wsi-button" onClick={()=>show("guide")}>User Manual</button><button className="wsi-button" onClick={()=>show("manage")}>Manage</button></div></div>
    {popup==="guide"&&<div className="wsi-inline">คอลัมน์ Total GMV, Affiliate, คะแนนร้านหรือข้อมูลที่ MCP ไม่คืนจะแสดง “—” ไม่ใช้ยอดโฆษณาแทน GMV ทั้งร้าน</div>}
    {popup==="manage"&&<div className="wsi-inline"><Link className="wsi-button" to="/stores">เปิดหน้าร้านค้าเดิม</Link><button className="wsi-button" onClick={()=>{setQuery("");setRanges(defaults());setRegion("");setCols([0,1,2,3,4,5,6,7,8]);setPopup("");setBatchAddress("")}}>Reset view</button></div>}
    <div className="wsi-row wsi-filterrow">{dateBar}<label className="wsi-search"><Search size={16}/><input aria-label="Search shops" placeholder="ค้นหาชื่อร้าน, Shop ID, ภูมิภาค หรือ Business Center" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label></div>
    <div className="wsi-row"><button className="wsi-button" onClick={()=>show("filters")}><Filter size={15}/>Filters</button>{region&&<button className="wsi-chip" onClick={()=>setRegion("")}>Region: {region} ×</button>}<button className="wsi-text" onClick={()=>{setRanges(defaults());setBatchAddress("")}}>Reset dates</button></div>
    {popup==="filters"&&<div className="wsi-inline"><label>Region <select value={region} onChange={e=>{setRegion(e.target.value);setPage(1)}}><option value="">ทั้งหมด</option>{regions.map(r=><option key={r}>{r}</option>)}</select></label></div>}
    <div className="wsi-row">{accountControl}<button className="wsi-button wsi-button-blue" disabled={!allValid||!accountOk||!storeQuery.data||batch.isFetching} onClick={()=>{setBatchAddress(address);if(activeBatch)void batch.refetch()}}>{batch.isFetching?"กำลังโหลด GMV Max…":"โหลด GMV Max ลงตาราง"}</button></div>
   </div>
   <div className="wsi-panel wsi-table-card"><div className="wsi-row wsi-issues"><button className="wsi-button wsi-button-blue" onClick={()=>{setRegion("");setQuery("");setNotice("");setPage(1)}}>All Shops</button><span>Suggested issues</span>{["GMV Fluctuation","Price Diagnosis","Low LIVE Supply"].map(x=><button className="wsi-button" key={x} onClick={()=>setNotice("MCP ที่เชื่อมไว้ยังไม่คืนผล "+x)}>{x}</button>)}</div>
   <div className="wsi-row wsi-table-tools"><div>{filtered.filter(s=>selected.includes(s.id)).length} / {filtered.length} selected</div><div className="wsi-mini-actions">{mode==="Seller View"&&<button className="wsi-button" onClick={()=>show("bulk")}>Bulk Actions</button>}<button className="wsi-button" onClick={()=>show("export")}><Download size={14}/>Export</button><button className="wsi-button" onClick={()=>show("columns")}><Settings2 size={14}/>Customize</button></div></div>
   {popup==="columns"&&<div className="wsi-inline wsi-column-panel">{labels.map((x,i)=><label key={x}><input type="checkbox" checked={cols.includes(i)} onChange={()=>setCols(v=>v.includes(i)?v.filter(n=>n!==i):[...v,i])}/>{x}</label>)}{mode==="Seller View"&&<><button className="wsi-button" onClick={()=>setCols([0,1,2,3,4,5,6,7,8])}>Default Column View</button>{Object.entries(presets).map(([key,val])=><button className="wsi-button" key={key} onClick={()=>setCols(val)}>{key}</button>)}<input aria-label="View name" value={viewName} onChange={e=>setViewName(e.target.value)}/><button className="wsi-button" disabled={!viewName.trim()} onClick={()=>{setPresets({...presets,[viewName.trim()]:cols});setViewName("")}}>Save view</button></>}</div>}
   {popup==="export"&&<div className="wsi-inline"><button className="wsi-button" onClick={()=>exportCsv(false)}>Export filtered rows</button><button className="wsi-button" onClick={()=>exportCsv(true)}>Export selected rows</button></div>}
   {popup==="bulk"&&<div className="wsi-inline"><button className="wsi-button" onClick={()=>setSelected(filtered.map(s=>s.id))}>Select all filtered</button><button className="wsi-button" onClick={()=>setSelected([])}>Clear selection</button></div>}
   {batch.data&&batch.data.unavailable>0&&<div className="wsi-inline">TikTok ไม่คืนรายงาน {batch.data.unavailable} รายการ จึงไม่แทนด้วย 0</div>}{notice&&<div className="wsi-inline" role="status">{notice}</div>}
   <div className="wsi-table-wrap"><table className={"wsi-table "+(mode==="Seller View"?"is-seller":"is-shop")}><thead>{mode==="Seller View"&&<tr className="wsi-groups"><th colSpan={2}></th><th colSpan={2}>Account Info</th><th>Operation &amp; Engagement</th><th>Violation / GNE</th>{shown.length>0&&<th colSpan={shown.length}>Overview</th>}</tr>}<tr><th className="wsi-selectcell"><input type="checkbox" aria-label="Select page" checked={all} onChange={()=>setSelected(prev=>all?prev.filter(k=>!rows.some(s=>s.id===k)):[...new Set([...prev,...rows.map(s=>s.id)])])}/></th><th>{mode==="Shop View"?"Shop Info":"Seller Info"}</th>
    {mode==="Seller View"&&<><th>Account Manager Name (Seller)</th><th>Tags</th><th>Contact</th><th>Shop Performance Score</th></>}{shown.map(i=><th className="wsi-num" key={i}><button title={i<7?"ไม่คืนเมตริกนี้จาก MCP":labels[i]} disabled={i<7} onClick={()=>setSort(s=>({key:i,asc:s?.key===i?!s.asc:false}))}>{labels[i]} {sort?.key===i?<ArrowDown size={12} style={{transform:sort.asc?"rotate(180deg)":undefined}}/>:<ArrowUpDown size={12}/>}</button></th>)}</tr></thead>
   <tbody>{rows.map(s=><tr key={s.id}><td><input type="checkbox" aria-label={"Select "+s.name} checked={selected.includes(s.id)} onChange={()=>setSelected(prev=>prev.includes(s.id)?prev.filter(x=>x!==s.id):[...prev,s.id])}/></td><td><div className="wsi-shopcell"><Avatar asset={s}/><div><Link to={"/shop-insights/"+s.id} onClick={()=>{setPopup("");setTab("Ads");setAdsTab("GMV Max")}}>{s.name}</Link><div>Shop ID: {s.id}　{s.region??""}</div><div>{s.owner??"—"} {linked.has(s.id)&&<span className="wsi-tag active">อ่าน GMV Max ได้</span>}</div></div></div></td>{mode==="Seller View"&&<><td>—</td><td>—</td><td>—</td><td>—</td></>}{shown.map(k=><td className="wsi-num" key={k}><strong>{money(value(s,k))}</strong><Delta n={delta(value(s,k),value(s,k,true))}/></td>)}</tr>)}</tbody></table>{!rows.length&&<Empty>ไม่พบร้านที่ตรงกับตัวกรอง</Empty>}</div>
   <footer className="wsi-footer"><span>แสดง {rows.length} จาก {filtered.length} ร้าน • “—” = ไม่มีข้อมูลจากแหล่งนี้หรือยังไม่ได้โหลดรายงาน</span><div><button className="wsi-button" disabled={p<=1} onClick={()=>setPage(p-1)}>‹</button><span>{p} / {pages}</span><button className="wsi-button" disabled={p>=pages} onClick={()=>setPage(p+1)}>›</button><select aria-label="Rows per page" value={size} onChange={e=>{setSize(Number(e.target.value));setPage(1)}}>{[5,10,30,50].map(n=><option key={n} value={n}>{n} / Page</option>)}</select></div></footer></div>
  </div>
 </section>;
}
