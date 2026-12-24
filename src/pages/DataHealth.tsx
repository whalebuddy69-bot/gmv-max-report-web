import {useEffect,useState} from "react";
import {Navigate} from "react-router-dom";
import {AlertTriangle,ShieldCheck,CircleAlert,Clock} from "lucide-react";
import {useAuthStore} from "@/store/authStore";
import {useDataHealth} from "@/hooks/useDataHealth";
import {healthTone} from "@/lib/dataHealth";
export function DataHealthPage(){
 const admin=useAuthStore(s=>s.user?.role==="admin"),records=useDataHealth();
 const [now,setNow]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(t);},[]);
 if(!admin)return <Navigate to="/" replace/>;
 const count=(tone:ReturnType<typeof healthTone>)=>records.filter(r=>healthTone(r,now)===tone).length;
 const date=(ms:number)=>new Intl.DateTimeFormat("th-TH",{dateStyle:"short",timeStyle:"medium",timeZone:"Asia/Bangkok"}).format(ms);
 return <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"><div className="mx-auto max-w-6xl space-y-4">
  <header><h1 className="text-2xl font-bold text-primary">Data Health Monitor</h1><p className="text-sm text-muted-foreground">ตรวจความสอดคล้องของรายงานอัตโนมัติ · ใช้เฉพาะข้อมูลที่โหลดแล้ว ไม่ใช่ AI และไม่ยิง API เพิ่ม</p></header>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{([{label:"ผ่านกฎที่ตรวจ",tone:"ok",Icon:ShieldCheck,color:"text-green-700"},{label:"ควรตรวจสอบ",tone:"warning",Icon:AlertTriangle,color:"text-amber-700"},{label:"ผิดพลาด",tone:"error",Icon:CircleAlert,color:"text-red-700"},{label:"ยังไม่ได้ตรวจเงื่อนไข",tone:"unchecked",Icon:Clock,color:"text-gray-600"}] as const).map(({label,tone,Icon,color})=><div key={tone} className="rounded-xl border bg-white p-4"><span className={"flex items-center gap-2 text-sm "+color}><Icon size={17}/>{label}</span><strong className={"mt-2 block text-3xl "+color}>{count(tone)}</strong></div>)}</div>
  <p className="text-xs text-muted-foreground">ตรวจเฉพาะรายงานในเซสชันนี้ ไม่ใช่การยืนยันข้อมูล TikTok ต้นทางทั้งหมด · ข้อมูลเก่ากว่า 5 นาทีจะแจ้งให้ตรวจรอบใหม่</p>
  {records.length===0?<div className="rounded-xl border bg-white p-6 text-muted-foreground">ยังไม่มีรายงานที่ตรวจ เปิดหน้ารายงานเพื่อเริ่มตรวจอัตโนมัติ</div>:<div className="space-y-3">{records.map((record,i)=>{const status=healthTone(record,now);return <section key={i} className="rounded-xl border bg-white p-4">
   <div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">{record.source}</h2><p className="text-xs text-muted-foreground">{record.scope} · {record.range}</p></div><strong className={status==="error"?"text-red-700":status==="warning"?"text-amber-700":status==="ok"?"text-green-700":"text-gray-600"}>{status==="error"?"ผิดพลาด":status==="warning"?"ควรตรวจสอบ":status==="ok"?"ผ่านกฎที่ตรวจ":"ยังไม่ได้ตรวจเงื่อนไข"}</strong></div>
   <p className="mt-2 text-xs text-muted-foreground">ตรวจล่าสุด {date(record.checkedAt)}{record.fetchedAt!==null?" · ดึงจากต้นทาง "+date(record.fetchedAt):""} · {record.checks} เงื่อนไข · {record.cross==="matched"?"ยอดเทียบข้ามรายงานที่ตรวจตรงกัน":record.cross==="difference"?"ยอดข้ามรายงานยังต่างกัน":"ยังไม่มีรายงานอิสระขอบเขตเดียวกันให้เทียบ"}</p>
   {record.issues.length?<ul className="mt-3 space-y-2">{record.issues.map(issue=><li key={issue.message} className="text-sm"><strong className={issue.tone==="error"?"text-red-700":"text-amber-700"}>{issue.message}</strong><p className="text-muted-foreground">{issue.action}</p></li>)}</ul>:status==="warning"?<p className="mt-2 text-sm">ผลตรวจเก่าแล้ว กลับไปดูหน้ารายงานเพื่ออัปเดต</p>:null}
  </section>;})}</div>}
 </div></div>;
}
