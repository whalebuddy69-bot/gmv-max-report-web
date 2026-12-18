import { Fragment,useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight,Download } from "lucide-react";
import { getLiveDaily,getLiveRooms,type LiveCreatorDay } from "@/api/liveDaily";
import type { DateRange,PerformanceFilters } from "@/api/performance";
import { toApiError } from "@/api/client";
import "./live-daily.css";

type Props={filters:PerformanceFilters;currency:string|null;timezone:string|null;shop:string};
type Preset="range"|"yesterday"|"today";
const Thai=new Intl.NumberFormat("th-TH",{maximumFractionDigits:2});
const dates=new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const DAY=86_400_000;
const dateLabel=(s:string)=>dates.format(new Date(s+"T00:00:00Z"));
const missing="—";
const emptyCreator="ไม่ทราบ Creator";
function accountToday(timezone:string|null){
  const format=(timeZone:string)=>new Intl.DateTimeFormat("sv-SE",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  try{return format(timezone??"Asia/Bangkok");}catch{return format("Asia/Bangkok");}
}
function money(n:number|null,currency:string|null){
  return n===null?missing:Thai.format(n)+(currency?" "+currency:"");
}
const count=(n:number|null)=>n===null?missing:Thai.format(n);
const roi=(n:number|null)=>n===null?missing:Thai.format(n)+"×";

async function exportRows(rows:LiveCreatorDay[],range:DateRange,shop:string,currency:string|null,fetchTime:string){
  const {utils,writeFile}=await import("xlsx");
  const data=[["ร้าน",shop],["ช่วงวันที่",range.from+" ถึง "+range.to],["สกุลเงิน",currency??"ไม่ได้ระบุ"],
    ["เวลาที่ดึงข้อมูล (UTC)",fetchTime],
    ["หมายเหตุ","ระบุ Creator ตามบัญชี TikTok ที่แคมเปญผูกไว้ · ไม่ใช่รายชื่อผู้ขึ้นไลฟ์ที่ตรวจสอบแยกแล้ว"],[],
    ["วันที่","Creator","Spend","GMV","ออเดอร์","ROI","จำนวนแคมเปญ","สถานะ"],
    ...rows.map(r=>[r.day,r.creator??emptyCreator,r.spend,r.gmv,r.orders,r.roi,r.campaignCount,r.provisional?"วันนี้ยังไม่ปิดยอด":"ข้อมูลย้อนหลัง"])];
  const sheet=utils.aoa_to_sheet(data);
  sheet["!cols"]=[{wch:20},{wch:38},{wch:16},{wch:16},{wch:13},{wch:13},{wch:17},{wch:25}];
  const report=utils.book_new();
  utils.book_append_sheet(report,sheet,"LIVE Daily");
  const safe=shop.normalize("NFC").replace(/[<>:"/\\|?*]/g,"-").replace(/\s+/g,"-").slice(0,65)||"Shop";
  writeFile(report,"Whalebuddy-LIVE-Daily-"+safe+"-"+range.from+"_"+range.to+".xlsx",{compression:true});
}

function Rooms({advertiserId,storeId,range,row,currency}:{advertiserId:string;storeId:string;range:DateRange;row:LiveCreatorDay;currency:string|null}){
  const data=useQuery({queryKey:["performance","live-rooms",advertiserId,storeId,range,row.day,row.key],
    queryFn:({signal})=>getLiveRooms(advertiserId,storeId,range,row.day,row.key,signal),staleTime:60_000,retry:false});
  if(data.isLoading)return <p role="status" className="wb-live-hint">กำลังโหลดรายละเอียดรอบ LIVE…</p>;
  if(data.isError)return <div role="alert" className="wb-live-hint">{toApiError(data.error).message} <button className="wb-text-button" type="button" disabled={data.isFetching} onClick={()=>void data.refetch()}>ลองอีกครั้ง</button></div>;
  if(!data.data)return null;
  return <div className="wb-live-rooms">
    {data.data.partial&&<p className="wb-live-hint">รายละเอียดบางรอบอาจไม่ครบ (ตรวจได้ {data.data.checked}/{data.data.total} แคมเปญ)</p>}
    {data.data.rooms.length?<><p className="wb-live-hint">ตัวเลขตามรอบที่ TikTok ส่งมา อาจไม่ตรงยอดรวมแคมเปญ</p>
      <div className="wb-live-table-wrap"><table className="wb-live-table" aria-label="รอบ LIVE">
        <thead><tr><th scope="col">รอบ LIVE</th><th scope="col">เริ่ม / ระยะเวลา</th><th scope="col">Spend</th><th scope="col">GMV</th><th scope="col">ออเดอร์</th><th scope="col">ROI</th></tr></thead>
        <tbody>{data.data.rooms.map(r=><tr key={r.roomId}>
          <th scope="row">{r.title??"LIVE "+r.roomId}<small>Room {r.roomId}{r.status==="ONGOING"?" · กำลัง LIVE":""}</small></th>
          <td>{r.startsAt??missing}<small>{r.duration??missing}</small></td>
          <td>{money(r.spend,currency)}</td><td>{money(r.gmv,currency)}</td><td>{count(r.orders)}</td><td>{roi(r.roi)}</td>
        </tr>)}</tbody>
      </table></div></>:<p className="wb-live-hint">TikTok ไม่คืนรอบ LIVE สำหรับแถวนี้</p>}
  </div>;
}

export function LiveDailyReport({filters,currency,timezone,shop}:Props){
  const {advertiserId,storeId,current}=filters;
  const [preset,setPreset]=useState<Preset>("range");
  const [chosen,setChosen]=useState("");
  const [expanded,setExpanded]=useState("");
  const [exportBusy,setExportBusy]=useState(false);
  const [exportError,setExportError]=useState("");
  const today=accountToday(timezone);
  const previous=new Date(Date.parse(today)-DAY).toISOString().slice(0,10);
  const range=preset==="range"?current:{from:preset==="today"?today:previous,to:preset==="today"?today:previous};
  const span=(Date.parse(range.to)-Date.parse(range.from))/DAY+1;
  const valid=Boolean(advertiserId&&storeId&&Number.isInteger(span)&&span>=1&&span<=14);
  const result=useQuery({queryKey:["performance","live-daily",advertiserId,storeId,range],
    queryFn:({signal})=>getLiveDaily(advertiserId,storeId,range,signal),enabled:valid,staleTime:60_000,retry:false});
  const days=result.data?.days??[];
  const selected=days.some(d=>d.day===chosen)?chosen:"";
  const pool=result.data?.rows??[];
  const rows=pool.filter(r=>!selected||r.day===selected);
  const exportRange=selected?{from:selected,to:selected}:range;
  const emptyDays=days.filter(d=>!d.hasRows&&(!selected||d.day===selected));
  const exporting=valid&&Boolean(result.data)&&!result.isFetching&&!result.isError&&rows.length>0&&!exportBusy;
  return <section className="wb-panel wb-panel-padded wb-live-daily" aria-labelledby="wb-live-daily-heading">
    <div className="wb-section-heading">
      <div><h2 id="wb-live-daily-heading">LIVE Daily ตาม Creator</h2>
        <p>หนึ่งแถวต่อ Creator ต่อวัน · รวมยอดจากแคมเปญที่ผูกกับบัญชี TikTok นั้น</p></div>
      <button className="wb-refresh" type="button" disabled={!exporting} onClick={async()=>{
        if(!exporting||!result.data)return;
        setExportBusy(true);setExportError("");
        try{await exportRows(rows,exportRange,shop,currency,result.data.fetchTime);}
        catch{setExportError("ดาวน์โหลดไม่สำเร็จ กรุณาลองอีกครั้ง");}
        finally{setExportBusy(false);}
      }}><Download size={15} aria-hidden/> {exportBusy?"กำลังส่งออก…":"ดาวน์โหลด LIVE Daily (.xlsx)"}</button>
    </div>
    <div className="wb-live-controls">
      <div className="wb-live-presets" role="group" aria-label="ช่วงเวลา LIVE Daily">
        {([["range","ใช้ช่วงที่เลือก"],["yesterday","เมื่อวาน"],["today","วันนี้"]] as const).map(([key,label])=>
          <button key={key} type="button" className="wb-text-button" aria-pressed={preset===key} onClick={()=>{setPreset(key);setChosen("");setExpanded("");setExportError("");}}>{label}</button>)}
      </div>
      {days.length>1&&<label className="wb-field"><span>วันที่ในรายงาน</span>
        <select value={selected} onChange={e=>{setChosen(e.target.value);setExpanded("");setExportError("");}}>
          <option value="">ทุกวันที่เลือก</option>{days.map(d=><option value={d.day} key={d.day}>{dateLabel(d.day)}{d.provisional?" · ยังไม่ปิดยอด":""}{!d.hasRows?" · ไม่มียอดที่รายงาน":""}</option>)}
        </select>
      </label>}
    </div>
    {!valid&&<p className="wb-live-hint">เลือกบัญชีและร้าน แล้วใช้ช่วงที่ไม่เกิน 14 วัน หรือกด “เมื่อวาน” เพื่อดูรายงานรายวัน</p>}
    {result.isLoading&&<p className="wb-live-hint" role="status">กำลังโหลดรายงาน LIVE จาก TikTok…</p>}
    {result.isError&&<div className="wb-live-hint" role="alert">{toApiError(result.error).message} <button className="wb-text-button" type="button" disabled={result.isFetching} onClick={()=>void result.refetch()}>ลองอีกครั้ง</button></div>}
    {exportError&&<p className="wb-live-hint" role="alert">{exportError}</p>}
    {result.data&&<p className="wb-live-hint">ดึงข้อมูล {new Intl.DateTimeFormat("th-TH",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(new Date(result.data.fetchTime))} น. (ไทย) · วันที่ในรายงานตามเขตเวลาบัญชี</p>}
    {emptyDays.length>0&&<p className="wb-live-hint">ไม่พบยอด LIVE ที่รายงาน: {emptyDays.map(d=>dateLabel(d.day)+(d.provisional?" (ยังไม่ปิดยอด)":"")).join(", ")}</p>}
    {!!rows.length&&<div className="wb-live-table-wrap"><table className="wb-live-table" aria-label="LIVE Daily ตาม Creator">
      <thead><tr><th scope="col">วันที่</th><th scope="col">Creator</th><th scope="col">Spend</th><th scope="col">GMV</th><th scope="col">ออเดอร์</th><th scope="col">ROI</th></tr></thead>
      <tbody>{rows.map(r=><Fragment key={r.key}><tr>
        <td>{dateLabel(r.day)}{r.provisional&&<small className="wb-live-badge">ยังไม่ปิดยอด</small>}</td>
        <th scope="row"><button className="wb-live-open" type="button" aria-expanded={expanded===r.key}
          onClick={()=>setExpanded(e=>e===r.key?"":r.key)}>
          <ChevronRight size={15} aria-hidden/> <span>{r.creator??emptyCreator}<small>{r.campaignCount} แคมเปญ</small></span>
        </button></th>
        <td>{money(r.spend,currency)}</td><td>{money(r.gmv,currency)}</td><td>{count(r.orders)}</td><td>{roi(r.roi)}</td>
      </tr>{expanded===r.key&&<tr><td colSpan={6}><Rooms advertiserId={advertiserId} storeId={storeId} range={range} row={r} currency={currency}/></td></tr>}</Fragment>)}</tbody>
    </table></div>}
  </section>;
}
