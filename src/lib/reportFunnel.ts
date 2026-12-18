import type { fetchAdsCampaigns,MetricValues } from "@/api/performance";

export type ReportCampaign=Awaited<ReturnType<typeof fetchAdsCampaigns>>[number];
type Group="awareness"|"video"|"traffic"|"interaction"|"other";
const objectiveGroups:Record<string,Group>={
 REACH:"awareness",AWARENESS:"awareness",RF_REACH:"awareness",
 VIDEO_VIEWS:"video",VIDEO_VIEW:"video",TRAFFIC:"traffic",
 ENGAGEMENT:"interaction",COMMUNITY_INTERACTION:"interaction",BRAND_CONSIDERATION:"interaction",
};
export function groupCampaign(row:ReportCampaign):Group{
 return objectiveGroups[row.objective.trim().toUpperCase()]??"other";
}
export const kpiByGroup={
 awareness:{key:"impressions",label:"Impressions",cost:"CPM / 1,000 ครั้ง",unit:1000},
 video:{key:"views6s",label:"ยอดดูวิดีโอ 6 วินาที",cost:"ต้นทุนต่อการดู",unit:1},
 traffic:{key:"clicks",label:"คลิกโฆษณา",cost:"ต้นทุนต่อคลิก",unit:1},
 interaction:{key:"engagement",label:"Engagement",cost:"ต้นทุนต่อ Engagement",unit:1},
} as const;
export function effectiveObjective(row:ReportCampaign){
 const group=groupCampaign(row);
 return group==="other"?undefined:kpiByGroup[group];
}
export function positiveRatio(a:number|null,b:number|null,multiplier=1){
 return a!=null&&b!=null&&b>0?a/b*multiplier:null;
}
export function summarizeFunnel(rows:ReportCampaign[]|undefined,group:Exclude<Group,"other">){
 const scope=rows?.filter(r=>groupCampaign(r)===group)??[];
 const def=kpiByGroup[group];
 function sum(key:keyof MetricValues){
   if(!scope.length||scope.some(r=>r.values[key]==null))return null;
   return scope.reduce((a,r)=>a+(r.values[key]??0),0);
 }
 const spend=sum("spend"), result=sum(def.key);
 return {...def,spend,result,unitCost:positiveRatio(spend,result,def.unit),count:scope.length};
}
export function funnelStage(row:ReportCampaign){
 const group=groupCampaign(row);
 return group==="awareness"?"Upper":group==="other"?"อื่น ๆ":"Middle";
}
export function displayCampaigns(rows:ReportCampaign[]|undefined,limit=5):ReportCampaign[]{
 const bySpend=[...(rows??[])].sort((a,b)=>(b.values.spend??0)-(a.values.spend??0)||a.id.localeCompare(b.id));
 const unique=bySpend.filter((r,i)=>bySpend.findIndex(other=>other.id===r.id)===i);
 const first=limit<2?[]:[unique.find(row=>funnelStage(row)==="Upper"),unique.find(row=>funnelStage(row)==="Middle")].filter((row):row is ReportCampaign=>Boolean(row));
 const ids=new Set(first.map(row=>row.id));
 return [...first,...unique.filter(row=>!ids.has(row.id))].slice(0,limit)
  .sort((a,b)=>["Upper","Middle","อื่น ๆ"].indexOf(funnelStage(a))-["Upper","Middle","อื่น ๆ"].indexOf(funnelStage(b))||(b.values.spend??0)-(a.values.spend??0));
}
