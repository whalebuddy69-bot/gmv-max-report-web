import { useRef,useState } from "react";
import { Download } from "lucide-react";
import {DEFAULT_ADS_COMPARISON_BASIS,type PerformanceFilters,type Section,type AdsComparisonBasis} from "@/api/performance";
import {saveVerifiedCreatorName} from "@/lib/creatorIdentityNames";
import {collectCreatorLivePowerPoint} from "@/lib/creatorLivePowerPointData";
import { collectWeeklyPowerPoint } from "@/lib/weeklyPowerPointData";
import { MAX_REPORT_DAYS, reportRanges } from "@/lib/weeklySlides";

type Props={filters:PerformanceFilters;account:string;shop:string;currency:string|null;timezone:string|null;unsaved:boolean;section?:Section;creatorMode?:boolean;adsComparisonBasis?:AdsComparisonBasis};
export function WeeklyPowerPointExport({filters,account,shop,currency,timezone,unsaved,section,creatorMode=false,adsComparisonBasis=DEFAULT_ADS_COMPARISON_BASIS}:Props) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [result,setResult]=useState<{incomplete:boolean}|null>(null);
  const active=useRef(false);
  const [identity,setIdentity]=useState("");const [identityName,setIdentityName]=useState("");const [identityNote,setIdentityNote]=useState("");
  const reason=unsaved?"กดใช้วันที่ก่อนส่งออก":!filters.advertiserId?"เลือกบัญชีโฆษณาก่อนส่งออก":!creatorMode&&section!=="ads"&&!filters.storeId?"เลือกร้านก่อนส่งออก":null;
  async function run() {
    if(active.current||reason) return;
    setResult(null);setError("");
    try {reportRanges(filters.current);} catch(e){setError(e instanceof Error?e.message:"วันที่ไม่ถูกต้อง");return;}
    active.current=true;setBusy(true);
    try {
      const [{pages,incomplete}, {makeWeeklyPowerPoint,weeklyPowerPointFilename}]=await Promise.all([
        creatorMode?collectCreatorLivePowerPoint(filters,{account,shop,currency,timezone}):collectWeeklyPowerPoint(filters,{account,shop,currency,timezone},section,adsComparisonBasis),import("@/lib/weeklyPowerPoint")
      ]);
      const pptx=makeWeeklyPowerPoint(pages,"Whalebuddy Report · "+(section==="ads"?account:shop)+" · "+filters.current.from+" ถึง "+filters.current.to);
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
    <span id="wb-weekly-help" className="wb-weekly-help">{reason??("PowerPoint · 1–"+MAX_REPORT_DAYS+" วัน · "+(creatorMode?"กราฟรายวัน / แคมเปญที่ใช้เงิน / Top 3":"เทียบช่วงก่อนหน้าอัตโนมัติ"))}</span>
    {error&&<div role="alert" className="wb-refresh-error">{error}</div>}
    {creatorMode&&filters.advertiserId&&<details className="wb-metric-picker"><summary>ชื่อ TikTok Account สำรองที่ตรวจสอบแล้ว</summary><div className="wb-metric-picker-body"><small>ใช้เฉพาะกรณี TikTok ส่งชื่อไม่ครบ โดยผูกกับ Identity ID จริงของบัญชีโฆษณานี้ ไม่แสดง ID ในรายงาน (เก็บในเบราว์เซอร์นี้)</small><label>Identity ID <input aria-label="Verified Identity ID" value={identity} onChange={e=>setIdentity(e.target.value)}/></label><label>ชื่อ TikTok Account <input aria-label="Verified TikTok Account name" value={identityName} onChange={e=>setIdentityName(e.target.value)}/></label><button type="button" className="wb-text-button" onClick={()=>{try{saveVerifiedCreatorName(filters.advertiserId,identity.trim(),identityName);setIdentityNote("บันทึกชื่อที่ตรวจสอบแล้วสำหรับ "+account);setIdentity("");setIdentityName("");}catch(e){setIdentityNote(e instanceof Error?e.message:"บันทึกไม่ได้");}}}>บันทึกชื่อที่ตรวจสอบแล้ว</button>{identityNote&&<span role="status">{identityNote}</span>}</div></details>}
    {result&&<div role="status" className="wb-weekly-help">ส่งไฟล์ PowerPoint ไปที่ดาวน์โหลดแล้ว{result.incomplete?" · ข้อมูลบางส่วนไม่ครบและระบุไว้ในรายงาน":""}</div>}
  </div>;
}
