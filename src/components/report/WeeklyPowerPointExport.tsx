import { useRef,useState } from "react";
import { Download } from "lucide-react";
import type { PerformanceFilters, Section } from "@/api/performance";
import {collectCreatorLivePowerPoint} from "@/lib/creatorLivePowerPointData";
import { collectWeeklyPowerPoint } from "@/lib/weeklyPowerPointData";
import { MAX_REPORT_DAYS, reportRanges } from "@/lib/weeklySlides";

type Props={filters:PerformanceFilters;account:string;shop:string;currency:string|null;timezone:string|null;unsaved:boolean;section?:Section;creatorMode?:boolean};
export function WeeklyPowerPointExport({filters,account,shop,currency,timezone,unsaved,section,creatorMode=false}:Props) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<{incomplete:boolean}|null>(null);
  const active=useRef(false);
  const reason=unsaved?"กดใช้วันที่ก่อนส่งออก":!filters.advertiserId||(!creatorMode&&section!=="ads"&&!filters.storeId)?"เลือกบัญชีและร้านก่อนส่งออก":null;
  async function run() {
    if(active.current||reason) return;
    setResult(null);setError("");
    try {reportRanges(filters.current);} catch(e){setError(e instanceof Error?e.message:"วันที่ไม่ถูกต้อง");return;}
    active.current=true;setBusy(true);
    try {
      const [{pages,incomplete}, {makeWeeklyPowerPoint,weeklyPowerPointFilename}]=await Promise.all([
        creatorMode?collectCreatorLivePowerPoint(filters,{account,shop,currency,timezone}):collectWeeklyPowerPoint(filters,{account,shop,currency,timezone},section),import("@/lib/weeklyPowerPoint")
      ]);
      const pptx=makeWeeklyPowerPoint(pages,"Whalebuddy Report · "+shop+" · "+filters.current.from+" ถึง "+filters.current.to);
      await pptx.writeFile({fileName:weeklyPowerPointFilename(creatorMode?"Creator-LIVE-"+account:section?section+"-"+(section==="ads"?account:shop):shop,filters.current.from,filters.current.to),compression:true});
      setResult({incomplete});
    }
    catch(e){setError(e instanceof Error?e.message:"ดาวน์โหลด PowerPoint ไม่สำเร็จ");}
    finally{active.current=false;setBusy(false);}
  }
  return <div className="wb-weekly-export">
    <button type="button" className="wb-refresh" disabled={busy||Boolean(reason)} onClick={()=>void run()} aria-describedby="wb-weekly-help">
      <Download size={16} aria-hidden/> {busy?"กำลังสร้าง PowerPoint…":"Export "+(creatorMode?"Continuous Ads · Creator":section?({ads:"Ads Manager",product:"Product GMV Max",live:"LIVE GMV Max"})[section]:"Overview")+" (.pptx)"}
    </button>
    <span id="wb-weekly-help" className="wb-weekly-help">{reason??("PowerPoint · 1–"+MAX_REPORT_DAYS+" วัน · เทียบช่วงก่อนหน้าอัตโนมัติ")}</span>
    {error&&<div role="alert" className="wb-refresh-error">{error}</div>}
    {result&&<div role="status" className="wb-weekly-help">ส่งไฟล์ PowerPoint ไปที่ดาวน์โหลดแล้ว{result.incomplete?" · ข้อมูลบางส่วนไม่ครบและระบุไว้ในรายงาน":""}</div>}
  </div>;
}
