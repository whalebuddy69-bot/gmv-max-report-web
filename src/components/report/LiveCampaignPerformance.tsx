import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {z} from "zod";
import {resolveCreatorNames,validCreatorName} from "@/lib/creatorIdentityNames";
import {CartesianGrid,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {http,request,toApiError} from "@/api/client";
import type {PerformanceFilters} from "@/api/performance";
type Mode="shop"|"creator";
const metrics=[
 {key:"spend",label:"Cost",kind:"money"},
 {key:"gmv",label:"Gross revenue",kind:"money"},{key:"orders",label:"SKU orders",kind:"count"},
 {key:"cpo",label:"Cost per order",kind:"money"},{key:"roi",label:"ROI",kind:"ratio"},
 {key:"views",label:"LIVE views",kind:"count"},{key:"costPerView",label:"Cost per LIVE view",kind:"money"},
 {key:"views10s",label:"10-second LIVE views",kind:"count"},{key:"costPer10s",label:"Cost per 10-second LIVE view",kind:"money"},
 {key:"follows",label:"LIVE follows",kind:"count"},
] as const;
type Key=(typeof metrics)[number]["key"];
const tableMetrics=[metrics[0],{key:"netCost",label:"Net Cost",kind:"money"} as const,...metrics.slice(1)] as const;
type TableKey=(typeof tableMetrics)[number]["key"];
const metric=z.number().nullable();
const values=z.record(metric);
const settings=z.object({targetRoiBudget:metric,maxDeliveryBudget:metric,targetRoi:metric,bidType:z.string().nullable(),scheduleType:z.string().nullable(),scheduleStart:z.string().nullable(),scheduleEnd:z.string().nullable(),accountName:z.string().nullable(),identityId:z.string().nullable(),roiProtection:z.string().nullable()}).optional();
const response=z.object({mode:z.enum(["shop","creator"]),totals:values,extended:z.boolean().optional(),fetchedAt:z.string().datetime(),campaigns:z.array(z.object({id:z.string(),name:z.string(),status:z.string(),values,settings}))});
const daily=z.object({mode:z.enum(["shop","creator"]),extended:z.boolean().optional(),fetchedAt:z.string().datetime(),days:z.array(z.object({date:z.string(),hasRows:z.boolean(),spend:metric,gmv:metric,orders:metric,roi:metric,cpo:metric,views:metric,views10s:metric.optional(),follows:metric.optional(),costPerView:metric.optional(),costPer10s:metric.optional()}))});
const format=new Intl.NumberFormat("th-TH",{maximumFractionDigits:2}),compact=new Intl.NumberFormat("th-TH",{notation:"compact",maximumFractionDigits:2});
const statuses:Record<string,string>={ENABLE:"Active",DISABLE:"Inactive",STATUS_DELIVERY_OK:"Active",STATUS_DELETE:"Deleted",STATUS_ENABLE:"Active",STATUS_DISABLE:"Inactive"};
const palette=["#2446e5","#12837d","#7555d5"];
const keys=metrics.map(x=>x.key);
function preferences(storage:string,defaults:Key[],max:number):Key[]{try{const a:unknown=JSON.parse(localStorage.getItem(storage)??"null");if(Array.isArray(a)){const list=[...new Set(a.filter((item):item is Key=>keys.includes(item)))].slice(0,max);if(list.length)return list;}}catch{}return defaults;}
const save=(storage:string,list:Key[])=>{try{localStorage.setItem(storage,JSON.stringify(list));}catch{}};
const dateLabel=(date:string)=>new Intl.DateTimeFormat("th-TH-u-ca-gregory",{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(date+"T00:00:00Z"));
function schedule(raw:string|null|undefined,zone:string){
 if(!raw)return "—";
 const d=new Date(raw.replace(" ","T")+"Z");
 if(!Number.isFinite(d.getTime()))return raw+" UTC";
 try {return new Intl.DateTimeFormat("en-CA",{timeZone:zone,dateStyle:"short",timeStyle:"short",hourCycle:"h23"}).format(d)}
 catch{return raw+" UTC";}
}
export function LiveCampaignPerformance({filters,currency,mode,timezone}:{filters:PerformanceFilters;currency:string|null;mode:Mode;timezone?:string|null}){
 const scope=mode==="creator"?"0":filters.storeId, zone=timezone??"UTC", storage="wb-live-"+mode;
 const [selected,setSelected]=useState<Key[]>(()=>preferences(storage+"-trend-v2",["spend","gmv","roi"],3));
 const [cards,setCards]=useState<Key[]>(()=>preferences(storage+"-cards-v2",["spend","orders","cpo","gmv","roi","views"],11));
 const [columns,setColumns]=useState<TableKey[]>(()=>{try{const saved:unknown=JSON.parse(localStorage.getItem(storage+"-columns-v3")??"null");if(Array.isArray(saved)){const list=[...new Set(saved.filter((k):k is TableKey=>tableMetrics.some(m=>m.key===k)))];if(list.length)return list;}}catch{}const old=preferences(storage+"-columns-v2",[...keys],10);return [old[0]!,"netCost",...old.slice(1)];});
 const [configuration,setConfiguration]=useState(true);
 const [page,setPage]=useState(1);
 const [sort,setSort]=useState<{key:TableKey;desc:boolean}>({key:"spend",desc:true});
 const toggle=(key:Key)=>{const next=selected.includes(key)?selected.filter(x=>x!==key):selected.length<3?[...selected,key]:[...selected.slice(1),key];if(next.length){setSelected(next);save(storage+"-trend-v2",next);}};
 const change=(key:Key,list:Key[],setter:(next:Key[])=>void,kind:string)=>{const next=list.includes(key)?list.filter(x=>x!==key):[...list,key];if(next.length){setter(next);save(storage+"-"+kind+"-v2",next);}};
 const toggleColumn=(key:TableKey)=>{const next=columns.includes(key)?columns.filter(x=>x!==key):[...columns,key];if(next.length){setColumns(next);try{localStorage.setItem(storage+"-columns-v3",JSON.stringify(next));}catch{}}};
 const args={advertiserId:filters.advertiserId,storeId:scope,...filters.current,mode};
 const q=useQuery({queryKey:["performance","live-campaigns",mode,filters.advertiserId,scope,filters.current],enabled:!!filters.advertiserId&&!!scope,retry:false,staleTime:60_000,refetchInterval:60_000,
 queryFn:({signal})=>request(response,"LIVE GMV Max campaigns",()=>http.get("/performance/live/campaigns",{signal,timeout:120000,params:args}))});
 const trend=useQuery({queryKey:["performance","live-trend",mode,filters.advertiserId,scope,filters.current],enabled:!!filters.advertiserId&&!!scope,retry:false,staleTime:60_000,refetchInterval:60_000,
 queryFn:({signal})=>request(daily,"LIVE GMV Max Daily Trend",()=>http.get("/performance/live/trend",{signal,timeout:120000,params:args}))});
 const data=q.data;
 const num=(v:number|null|undefined,kind:"money"|"count"|"ratio"="count")=>v==null?"—":format.format(v)+(kind==="ratio"?"×":kind==="money"&&currency?" "+currency:"");
 const show=(key:TableKey,v:number|null|undefined)=>num(v,tableMetrics.find(m=>m.key===key)!.kind);
 const label=mode==="creator"?"Continuous Ads · Creator (All shops)":"Shop LIVE GMV Max · ร้านค้าที่เลือก";
 const listed=mode==="creator"?resolveCreatorNames(filters.advertiserId,data?.campaigns??[]):data?.campaigns??[];
 const rows=[...listed].sort((a,b)=>{const av=a.values[sort.key],bv=b.values[sort.key];return av==null?bv==null?0:1:bv==null?-1:sort.desc?bv-av:av-bv;});
 const totalPages=Math.max(1,Math.ceil(rows.length/25)),currentPage=Math.min(page,totalPages),pagedRows=rows.slice((currentPage-1)*25,currentPage*25);
 const dated=trend.data?.days??[];
 return <section className="wb-panel wb-panel-padded" aria-label="LIVE GMV Max Performance">
 <div className="wb-section-heading"><div><h2>LIVE GMV Max Performance</h2><p>{label} · {filters.current.from} – {filters.current.to}</p></div>{data&&<small>{data.campaigns.length} แคมเปญ · อัปเดต {new Date(data.fetchedAt).toLocaleString("th-TH")}</small>}</div>
 {!filters.advertiserId||!scope?<p className="wb-message">เลือกบัญชีโฆษณา{mode==="shop"?" และร้านค้า":""}เพื่อดู LIVE</p>:q.isPending?<p role="status" className="wb-message">กำลังโหลดแคมเปญ LIVE จาก TikTok…</p>:q.isError&&!data?<p className="wb-refresh-error" role="alert">{toApiError(q.error).message} <button type="button" className="wb-text-button" onClick={()=>void q.refetch()}>ลองใหม่</button></p>:data&&<>
 {q.isError&&<p className="wb-refresh-error">รีเฟรชไม่สำเร็จ แสดงข้อมูลล่าสุดที่ยืนยันไว้</p>}
 {data.extended===false&&<p className="wb-note">TikTok ไม่รองรับเมตริกเสริมบางรายการในรอบนี้ · ยังแสดงเมตริกหลักตามจริง</p>}
 <details className="wb-metric-picker wb-kpi-settings"><summary>Customize Metrics · การ์ด LIVE <span>{cards.length} ตัว</span></summary><div className="wb-metric-picker-body"><fieldset><legend>เลือกเมตริกการ์ด</legend><div className="wb-metric-picker-options">{metrics.map(m=><label key={m.key}><input type="checkbox" checked={cards.includes(m.key)} disabled={cards.length===1&&cards.includes(m.key)} onChange={()=>change(m.key,cards,setCards,"cards")}/>{m.label}</label>)}</div></fieldset></div></details>
 <div className="wb-kpi-grid">{cards.map(key=>{const index=selected.indexOf(key);return <button type="button" key={key} className="wb-panel wb-kpi wb-selectable-kpi" style={index>=0?{borderColor:palette[index]}:undefined} aria-pressed={index>=0} onClick={()=>toggle(key)}><span className="wb-metric-name">{metrics.find(m=>m.key===key)!.label}</span><strong className="wb-metric-value">{show(key,data.totals[key])}</strong>{index>=0&&<span className="wb-trend-selection" style={{color:palette[index]}}>● แสดงในกราฟ</span>}</button>})}</div>
 <section className="wb-panel wb-panel-padded" style={{marginTop:"1rem"}} aria-label="แนวโน้ม LIVE GMV Max">
 <div className="wb-section-heading"><div><h3>แนวโน้ม Performance รายวัน · {mode==="creator"?"Creator":"Shop"}</h3><p>เลือกการ์ดหรือเมตริกได้สูงสุด 3 เส้น · แกนตามหน่วยจริง · {label}</p></div><span>{selected.length}/3 Metrics</span></div>
 <div className="wb-trend-picker">{metrics.map(m=>{const i=selected.indexOf(m.key);return <button key={m.key} className="wb-trend-chip" type="button" aria-pressed={i>=0} onClick={()=>toggle(m.key)} style={i>=0?{borderColor:palette[i],color:palette[i]}:undefined}>{i>=0?"● ":""}{m.label}</button>})}</div>
 {trend.isPending?<p className="wb-note" role="status">กำลังโหลดแนวโน้มรายวัน…</p>:trend.isError&&!trend.data?<p className="wb-note">{toApiError(trend.error).message} <button type="button" className="wb-text-button" onClick={()=>void trend.refetch()}>ลองอีกครั้ง</button></p>:!dated.some(row=>selected.some(k=>row[k]!=null))?<p className="wb-note">ไม่พบข้อมูลรายวันสำหรับเมตริกที่เลือก</p>:<div className="wb-chart" role="img" aria-label="LIVE GMV Max รายวันตามเมตริกที่เลือก">
 <ResponsiveContainer width="100%" height="100%" minWidth={0}><LineChart data={dated} margin={{top:14,right:12,left:0,bottom:4}}><CartesianGrid stroke="#e7edf8" vertical={false}/><XAxis dataKey="date" minTickGap={22} tickLine={false} axisLine={false} tickFormatter={dateLabel}/>
 {selected.map((key,i)=><YAxis key={key} yAxisId={key} width={63} orientation={i===0?"left":"right"} tick={{fill:palette[i],fontSize:10}} axisLine={{stroke:palette[i]}} tickFormatter={(v:number)=>compact.format(v)+(metrics.find(m=>m.key===key)?.kind==="ratio"?"×":"")}/>)}
 <Tooltip filterNull={false} labelFormatter={v=>dateLabel(String(v))} formatter={(v,n,e)=>[show(e.dataKey as Key,typeof v==="number"?v:null),n]}/>
 {selected.map((key,i)=><Line key={key} yAxisId={key} name={metrics.find(m=>m.key===key)!.label} dataKey={key} stroke={palette[i]} strokeWidth={2.8} connectNulls={false} isAnimationActive={false} dot={dated.length<=31}/>)}</LineChart></ResponsiveContainer></div>}
 <details className="wb-trend-table"><summary>ดูตัวเลขรายวัน</summary><table><thead><tr><th>วันที่</th>{selected.map(key=><th key={key}>{metrics.find(m=>m.key===key)!.label}</th>)}</tr></thead><tbody>{dated.map(row=><tr key={row.date}><th>{dateLabel(row.date)}</th>{selected.map(key=><td key={key}>{show(key,row[key])}</td>)}</tr>)}</tbody></table></details>
 <p className="wb-note">ROI และต้นทุนต่อผลลัพธ์ของช่วงรวมคำนวณจากยอดจริง ไม่เฉลี่ยอัตรารายแคมเปญ — หมายถึงข้อมูลไม่มีหรือคำนวณไม่ได้</p>
 </section>
 <h3 style={{marginTop:"1.25rem"}}>แคมเปญ LIVE GMV Max · {label}</h3>
 <details className="wb-metric-picker"><summary>Customize Metrics · แคมเปญ <span>{columns.length} ตัว</span></summary><div className="wb-metric-picker-body"><fieldset><legend>เมตริกผลลัพธ์</legend><div className="wb-metric-picker-options">{tableMetrics.map(m=><label key={m.key}><input type="checkbox" checked={columns.includes(m.key)} disabled={columns.length===1&&columns.includes(m.key)} onChange={()=>toggleColumn(m.key)}/>{m.label}</label>)}</div></fieldset><label><input type="checkbox" checked={configuration} onChange={e=>setConfiguration(e.target.checked)}/> แสดงค่าตั้งแคมเปญ / งบประมาณ</label></div></details>
 <p className="wb-note">ค่าตั้งแคมเปญเป็นข้อมูลจาก API ไม่ใช่ยอดใช้จ่าย · ROI protection เป็นสถานะที่ API ส่งมา ไม่ใช่คำยืนยันสิทธิ์ชดเชย · Cross-placement coupon revenue, Benefits, Total budget และ Boost budgets ไม่พบฟิลด์ที่ยืนยันจาก API จึงไม่สร้างตัวเลขแทน</p>
 {rows.length?<div className="wb-insight-scroll"><table className="wb-insight-table"><thead><tr><th>Campaign name</th><th>Status</th>{configuration&&<><th>Available TikTok accounts</th><th>ROI protection (API)</th><th>Optimization mode</th><th>Schedule time ({zone})</th><th>Target ROI</th><th>Target ROI budget</th><th>Max delivery budget</th></>}{columns.map(key=><th key={key}><button type="button" className="wb-text-button" aria-label={"Sort "+tableMetrics.find(m=>m.key===key)!.label} onClick={()=>{setPage(1);setSort(old=>({key,desc:old.key===key?!old.desc:true}));}}>{tableMetrics.find(m=>m.key===key)!.label} ↕</button></th>)}</tr></thead><tbody>{pagedRows.map(c=><tr key={c.id}><th scope="row" className="wb-insight-name">{c.name}<br/><small>{c.id}</small></th><td>{statuses[c.status]??(c.status||"—")}</td>
 {configuration&&<><td>{validCreatorName(c.settings?.accountName)??"—"}<br/><small>{c.settings?.identityId??""}</small></td><td>{c.settings?.roiProtection??"—"}</td><td>{c.settings?.bidType==="CUSTOM"?"Target ROI":c.settings?.bidType??"—"}</td><td>{schedule(c.settings?.scheduleStart,zone)}<br/><small>{c.settings?.scheduleType??""}{c.settings?.scheduleType&&c.settings.scheduleType!=="Continuously"&&c.settings.scheduleEnd?" · "+schedule(c.settings.scheduleEnd,zone):""}</small></td><td>{num(c.settings?.targetRoi,"ratio")}</td><td>{num(c.settings?.targetRoiBudget,"money")}</td><td>{num(c.settings?.maxDeliveryBudget,"money")}</td></>}
 {columns.map(key=><td key={key}>{show(key,c.values[key])}</td>)}</tr>)}</tbody></table></div>:<p className="wb-note">TikTok ไม่ส่งรายการแคมเปญในช่วงนี้ ยังไม่สรุปว่ายอดเป็นศูนย์</p>}{rows.length>25&&<nav className="wb-creative-pagination" aria-label="หน้าแคมเปญ LIVE"><button type="button" className="wb-text-button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>ก่อนหน้า</button><span>หน้า {currentPage}/{totalPages} · {rows.length} แคมเปญ</span><button type="button" className="wb-text-button" disabled={currentPage>=totalPages} onClick={()=>setPage(currentPage+1)}>ถัดไป</button></nav>}
 </>}
 </section>;
}
