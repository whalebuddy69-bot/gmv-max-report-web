import type { PerformanceFilters, Section, AdsComparisonBasis, PerformanceReport } from "@/api/performance";
import { DEFAULT_ADS_COMPARISON_BASIS, fetchAdsCampaigns, fetchCreativeCovers, fetchPerformanceReport, fetchProductRankings } from "@/api/performance";
import { reportRanges, type ReportSources } from "./weeklySlides";
import { renderExecutiveWeekly } from "./executiveWeekly";
import { getLiveDaily } from "@/api/liveDaily";
type Scope = {currency:string|null;timezone:string|null;account:string;shop:string};
async function collect(filters:PerformanceFilters, signal:AbortSignal, sections:Section[]):Promise<ReportSources> {
  const read=(section:Section)=>fetchPerformanceReport({...filters,comparison:filters.current},section,signal,false,true);
  const data=await Promise.allSettled(sections.map(read));
  const map:ReportSources={};
  sections.forEach((section,i)=>{const a=data[i]; if(a?.status==="fulfilled") map[section]=a.value;});
  // Retry omitted headline metrics once, serially, before the per-video fan-out.
  for(const section of sections) {
    if(map[section]||signal.aborted) continue;
    try { map[section]=await read(section); } catch { /* Report marks unavailable data. */ }
  }
  return map;
}
export async function collectWeeklyPowerPoint(filters:PerformanceFilters,scope:Scope, section?:Section,adsBasis:AdsComparisonBasis=DEFAULT_ADS_COMPARISON_BASIS) {
  if(!filters.advertiserId||(section!=="ads"&&!filters.storeId)) throw new Error("เลือกบัญชีโฆษณาและร้านก่อนส่งออก");
  const sections:Section[]=section?[section]:["ads","product","live"];
  const ranges=reportRanges(filters.current);
  const signal=AbortSignal.timeout(155_000);
  const cohort=sections.includes("ads")&&adsBasis==="current-campaigns";
  const unscopedSections=cohort?sections.filter(s=>s!=="ads"):sections;
  // Same exact current activity IDs as the on-screen Ads tab; never fall back to lifetime totals.
  const adsNow=sections.includes("ads")?await fetchAdsCampaigns(filters.advertiserId,ranges.current,signal).catch(()=>undefined):undefined;
  const ids=adsNow?[...new Set(adsNow.map(row=>row.id))].sort():undefined;
  const current=await collect({...filters,current:ranges.current},signal,unscopedSections);
  const previous=await collect({...filters,current:ranges.comparison},signal,unscopedSections);
  if(cohort&&ids){
    let exact:PerformanceReport|undefined;
    if(!ids.length){
      const period={totals:{spend:0,impressions:0,clicks:0,conversions:0,ctr:null,cpc:null},days:[]};
      exact={current:period,comparison:period,fetchedAt:new Date().toISOString(),cohortCount:0};
    } else if(ids.length<=120) {
      exact=await fetchPerformanceReport({...filters,current:ranges.current,comparison:ranges.comparison},"ads",signal,false,false,false,ids).catch(()=>undefined);
      if(exact?.cohortCount!==ids.length)exact=undefined;
    }
    if(exact){current.ads=exact;previous.ads={...exact,current:exact.comparison};}
  }
  if(!Object.values(current).some(r=>Object.values(r.current.totals).some(v=>v!=null))) {
    throw new Error("ยังไม่มีข้อมูลจาก TikTok สำหรับสร้างรายงาน กรุณาตรวจการเชื่อมต่อแล้วลองใหม่");
  }
  // Give the exact Ads asset lookup its own request before the larger GMV fan-out.
  const coverSignal=()=>AbortSignal.any([signal,AbortSignal.timeout(33_000)]);
  const adsCovers=sections.includes("ads")
    ? await fetchCreativeCovers(filters,coverSignal(),"ads").catch(()=>null) : null;
  const productCovers=sections.includes("product")
    ? await fetchCreativeCovers(filters,coverSignal(),"product").catch(()=>null) : null;
  const [adsPrior,ranking,liveCreators]=await Promise.all([
    sections.includes("ads") ? fetchAdsCampaigns(filters.advertiserId,ranges.comparison,signal).catch(()=>undefined) : undefined,
    sections.includes("product") ? fetchProductRankings(filters.advertiserId,filters.storeId,filters.current,signal).catch(()=>undefined) : undefined,
    sections.includes("live") ? getLiveDaily(filters.advertiserId,filters.storeId,filters.current,signal).then(x=>x.rows).catch(()=>undefined) : undefined,
  ]);
  const adsBefore=cohort?(ids&&adsPrior?adsPrior.filter(row=>ids.includes(row.id)):undefined):adsPrior;
  const unknown={status:"unconfirmed" as const,clips:[]};
  const creativeCovers={ads:adsCovers?.ads??unknown,product:productCovers?.product??unknown};
  const dateParts=(timeZone:string)=>new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  let ymd;try{ymd=dateParts(scope.timezone??"Asia/Bangkok");}catch{ymd=dateParts("Asia/Bangkok");}
  const today=["year","month","day"].map(k=>ymd.find(p=>p.type===k)?.value).join("-");
  const pages=renderExecutiveWeekly({...scope,section,ranges,current,previous,adsComparisonBasis:adsBasis,adsCampaigns:{current:adsNow,previous:adsBefore},ranking,liveCreators,creativeCovers,isProvisional:filters.current.to>=today});
  const missingCovers=sections.filter(s=>s!=="live").some(s=>{const group=creativeCovers?.[s];return !group||
    group.status!=="confirmed"||group.clips.some(clip=>!clip.cover||!clip.link);});
  return {pages,incomplete:missingCovers||(sections.includes("ads")&&(!adsNow||!adsBefore))||(sections.includes("live")&&!liveCreators)||(sections.includes("product")&&ranking?.creatorStatus!=="available")||
    (ranking?.creatorCoverage?.unidentifiedVideos??0)>0||[current,previous].some(group=>Object.keys(group).length<sections.length)};
}
