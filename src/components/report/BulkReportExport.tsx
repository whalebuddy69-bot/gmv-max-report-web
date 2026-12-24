import { useRef,useState } from "react";
import { Download, Layers } from "lucide-react";
import { DEFAULT_ADS_COMPARISON_BASIS, fetchPerformanceAccount,fetchPerformanceStores,type PerformanceFilters,type Section,type AdsComparisonBasis } from "@/api/performance";
import {collectCreatorLivePowerPoint} from "@/lib/creatorLivePowerPointData";
import { collectWeeklyPowerPoint } from "@/lib/weeklyPowerPointData";
import { reportRanges } from "@/lib/weeklySlides";
type Choice={id:string;name:string};
type ShopState={status:"loading"|"ready"|"error";shops:Choice[]};
type Target={account:Choice;shop?:Choice};
type Props={accounts:Choice[];filters:PerformanceFilters;section?:Section;currentShops:Choice[];unsaved:boolean;creatorMode?:boolean;adsComparisonBasis?:AdsComparisonBasis};
type Outcome={target:string;status:"complete"|"partial"|"failed"|"cancelled";file?:string;message?:string};
const MAX_FILES=40;
const title=(section?:Section)=>section?({ads:"Ads Manager",product:"Product GMV Max",live:"LIVE GMV Max"})[section]:"Overview";
export function BulkReportExport({accounts,filters,section,currentShops,unsaved,creatorMode=false,adsComparisonBasis=DEFAULT_ADS_COMPARISON_BASIS}:Props){
 const needsShop=section!=="ads"&&!creatorMode;
 const reportTitle=creatorMode?"Continuous Ads · Creator":title(section);
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<string[]>([]);
 const [directories,setDirectories]=useState<Record<string,ShopState>>({});
 const [shops,setShops]=useState<Record<string,string[]>>({});
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState("");
 const [outcomes,setOutcomes]=useState<Outcome[]>([]);
 const [error,setError]=useState("");
 const [downloaded,setDownloaded]=useState(false);
 const active=useRef(false),stop=useRef(false);
 const directoryRequest=useRef(new Set<string>());
 async function loadShops(id:string){
  if(directoryRequest.current.has(id))return;
  directoryRequest.current.add(id);setDirectories(old=>({...old,[id]:{status:"loading",shops:[]}}));
  try{const choices=await fetchPerformanceStores(id,AbortSignal.timeout(20000));setDirectories(old=>({...old,[id]:{status:"ready",shops:choices}}));}
  catch{setDirectories(old=>({...old,[id]:{status:"error",shops:[]}}));}
  finally{directoryRequest.current.delete(id);}
 }
 function toggleAccount(id:string){
  if(selected.includes(id)){setSelected(old=>old.filter(x=>x!==id));return;}
  setSelected(old=>[...old,id]);if(needsShop&&directories[id]?.status!=="ready")void loadShops(id);
 }
 function useCurrent(){
  if(!filters.advertiserId||!accounts.some(a=>a.id===filters.advertiserId))return;
  setSelected(old=>[...new Set([...old,filters.advertiserId])]);
  if(needsShop){
   if(currentShops.length){setDirectories(old=>({...old,[filters.advertiserId]:{status:"ready",shops:currentShops}}));}
   else void loadShops(filters.advertiserId);
   if(currentShops.some(s=>s.id===filters.storeId))setShops(old=>({...old,[filters.advertiserId]:[...new Set([...(old[filters.advertiserId]??[]),filters.storeId])]}));
  }
 }
 function toggleShop(account:string,shop:string){
  setShops(old=>({...old,[account]:(old[account]??[]).includes(shop)?(old[account]??[]).filter(s=>s!==shop):[...(old[account]??[]),shop]}));
 }
 const validAccounts=accounts.filter(a=>selected.includes(a.id));
 const missingShops=needsShop&&validAccounts.some(a=>directories[a.id]?.status!=="ready"||!(shops[a.id]??[]).some(id=>directories[a.id]?.shops.some(s=>s.id===id)));
 const targets:Target[]=validAccounts.flatMap(account=>needsShop?(directories[account.id]?.shops??[]).filter(s=>(shops[account.id]??[]).includes(s.id)).map(shop=>({account,shop})):[{account}]);
 const reason=unsaved?"กดใช้วันที่ก่อนส่งออก":!validAccounts.length?"เลือกบัญชีโฆษณา":missingShops?"เลือกร้าน GMV Max ของทุกบัญชีที่เลือก":targets.length>MAX_FILES?`เลือกไม่เกิน ${MAX_FILES} ไฟล์ต่อรอบเพื่อความเสถียร`:null;
 async function run(){
   if(active.current||reason||!targets.length)return;
   try{reportRanges(filters.current);}catch(e){setError(e instanceof Error?e.message:"วันที่ไม่ถูกต้อง");return;}
   active.current=true;stop.current=false;setBusy(true);setError("");setOutcomes([]);setDownloaded(false);
   const snapshot=targets.map(t=>({...t})),results:Outcome[]=[];
   const period={...filters.current},comparison={...filters.comparison},reportSection=section;
   try{
    const [{default:JSZip},{makeWeeklyPowerPoint,weeklyPowerPointFilename}]=await Promise.all([import("jszip"),import("@/lib/weeklyPowerPoint")]);
    const zip=new JSZip();
    // One report at a time: each report internally fans out to several TikTok reads.
    // Separate PPTX per exact account/shop, no merging or cross-account replay.
    for(let i=0;i<snapshot.length;i++){
      const {account,shop}=snapshot[i]!,label=account.name+(shop?" / "+shop.name:"");
      if(stop.current){results.push({target:label,status:"cancelled"});setOutcomes([...results]);continue;}
      setProgress(`กำลังสร้าง ${i+1}/${snapshot.length} · ${label}`);
      try{
        const signal=AbortSignal.timeout(25000);
        const accountInfo=await fetchPerformanceAccount(account.id,signal);
        if(shop){const allowed=await fetchPerformanceStores(account.id,signal);if(!allowed.some(x=>x.id===shop.id))throw Error("บัญชีนี้ไม่มีสิทธิ์ร้านที่เลือก");}
        const targetFilters:PerformanceFilters={advertiserId:account.id,storeId:shop?.id??"",current:period,comparison};
        const scope={account:account.name,shop:shop?.name??"",currency:accountInfo.currency,timezone:accountInfo.timezone};
        const {pages,incomplete}=creatorMode?await collectCreatorLivePowerPoint(targetFilters,scope):await collectWeeklyPowerPoint(targetFilters,scope,reportSection,adsComparisonBasis);
        const pptx=makeWeeklyPowerPoint(pages,"WhaleBuddy · "+reportTitle+" · "+label+" · "+period.from+" ถึง "+period.to);
        const file=weeklyPowerPointFilename(reportTitle+"-"+account.name+(shop?"-"+shop.name:""),period.from,period.to).replace(/\.pptx$/, "-"+account.id+(shop?"-"+shop.id:"")+".pptx");
        const bytes=await pptx.write({outputType:pptx.OutputType.arraybuffer,compression:true});
        if(!(bytes instanceof ArrayBuffer))throw Error("สร้างไฟล์ PowerPoint ไม่สำเร็จ");
        zip.file(file,bytes);
        results.push({target:label,status:incomplete?"partial":"complete",file});
      }catch(e){results.push({target:label,status:"failed",message:e instanceof Error?e.message:"ไม่สามารถสร้างรายงานได้"});}
      setOutcomes([...results]);
    }
    const success=results.filter(r=>r.file).length;
    if(!success){setError("ไม่มีรายงานที่สร้างสำเร็จ กรุณาดูสถานะแต่ละรายการ");return;}
    zip.file("REPORT-STATUS.txt",["WhaleBuddy Bulk Export · "+reportTitle,period.from+" ถึง "+period.to,"รายงานแยกบัญชี/ร้าน ไม่รวมข้อมูลข้ามบัญชี",...results.map(r=>r.target+" | "+r.status+" | "+(r.file??r.message??""))].join("\n"));
    setProgress("กำลังบีบอัดไฟล์รายงาน…");
    const blob=await zip.generateAsync({type:"blob",compression:"STORE"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="WhaleBuddy-"+(creatorMode?"creator-live":reportSection??"overview")+"-bulk-"+period.from+"_to_"+period.to+".zip";
    document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
    setDownloaded(true);
   }catch(e){setError(e instanceof Error?e.message:"สร้าง ZIP ไม่สำเร็จ");}
   finally{setBusy(false);active.current=false;setProgress("");}
 }
 const filtered=accounts.filter(a=>a.name.toLowerCase().includes(search.toLowerCase())||a.id.includes(search));
 return <details className="wb-panel wb-bulk-export">
  <summary><Layers size={17}/> Bulk Export · {reportTitle} <span>{targets.length} ไฟล์</span></summary>
  <div className="wb-bulk-body">
   <p>เลือกหลายบัญชี{needsShop?"และหลายร้าน":""} · วันที่ {filters.current.from} ถึง {filters.current.to} · 1 ไฟล์ PPTX ต่อ{needsShop?"คู่บัญชี–ร้าน":"บัญชี"} ภายใน ZIP เดียว</p>
   {needsShop&&<p className="wb-note">ร้านจะแสดงเฉพาะบัญชีที่ได้รับสิทธิ์ ใน Overview ยอด Ads เป็นระดับบัญชีของแต่ละรายงาน ไม่ใช่ยอดแยกร้าน</p>}
   <div className="wb-bulk-actions"><input aria-label="ค้นหาบัญชีเพื่อ Export" placeholder="ค้นหาบัญชีโฆษณา" value={search} onChange={e=>setSearch(e.target.value)} disabled={busy}/><button type="button" className="wb-text-button" onClick={useCurrent} disabled={busy||!filters.advertiserId}>เพิ่มบัญชี/ร้านที่เปิดอยู่</button><button className="wb-text-button" type="button" disabled={busy} onClick={()=>{setSelected([]);setShops({});}}>ล้างที่เลือก</button></div>
   <div className="wb-bulk-accounts">{filtered.map(account=><label key={account.id}><input type="checkbox" aria-label={"Export "+account.name} checked={selected.includes(account.id)} disabled={busy} onChange={()=>toggleAccount(account.id)}/>{account.name}</label>)}</div>
   {needsShop&&validAccounts.map(account=><div className="wb-bulk-shops" key={account.id}><strong>{account.name}</strong>
    {directories[account.id]?.status==="loading"?<p>กำลังตรวจร้านที่อนุญาต…</p>:directories[account.id]?.status==="error"?<button className="wb-text-button" onClick={()=>void loadShops(account.id)} disabled={busy}>ดึงรายชื่อร้านใหม่</button>:!directories[account.id]?.shops.length?<p>ไม่พบร้านที่มีสิทธิ์</p>:<div className="wb-bulk-accounts">{directories[account.id]!.shops.map(shop=><label key={shop.id}><input type="checkbox" aria-label={"Export "+account.name+" / "+shop.name} checked={(shops[account.id]??[]).includes(shop.id)} disabled={busy} onChange={()=>toggleShop(account.id,shop.id)}/>{shop.name}</label>)}</div>}
   </div>)}
   <div className="wb-bulk-actions"><button type="button" className="wb-refresh" disabled={busy||!!reason} onClick={()=>void run()}><Download size={16}/> {busy?"กำลังสร้างรายงาน":"Export "+targets.length+" ไฟล์ (.zip)"}</button>{busy&&<button type="button" className="wb-text-button" onClick={()=>{stop.current=true;setProgress("จะหยุดหลังรายงานที่กำลังทำเสร็จ");}}>หยุดหลังไฟล์นี้</button>}<span role="status">{progress||reason||"พร้อมส่งออกทีเดียว"}</span></div>
   {downloaded&&<p role="status">ดาวน์โหลด ZIP แล้ว · สร้างสำเร็จ {outcomes.filter(x=>x.file).length}/{outcomes.length} ไฟล์</p>}
   {error&&<p role="alert" className="wb-refresh-error">{error}</p>}
   {outcomes.length>0&&<ul className="wb-bulk-results">{outcomes.map((r,i)=><li key={i}>{r.target}: {({complete:"สำเร็จ",partial:"ข้อมูลบางส่วนไม่ครบ",failed:"ไม่สำเร็จ",cancelled:"หยุดแล้ว"})[r.status]} {r.message??""}</li>)}</ul>}
  </div>
 </details>;
}
