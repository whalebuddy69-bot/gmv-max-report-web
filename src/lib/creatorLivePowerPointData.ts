import {z} from "zod";
import {http,request} from "@/api/client";
import type {PerformanceFilters} from "@/api/performance";
import {reportRanges,type ReportPage} from "./weeklySlides";
const number=z.number().nullable();
const metric=z.object({spend:number,gmv:number,orders:number,roi:number});
const campaigns=z.object({mode:z.literal("creator"),totals:metric,campaigns:z.array(z.object({id:z.string(),name:z.string(),status:z.string(),values:metric})),fetchedAt:z.string().datetime()});
const days=z.object({mode:z.literal("creator"),days:z.array(z.object({date:z.string(),spend:number,gmv:number,orders:number,roi:number,cpo:number,views:number,hasRows:z.boolean()})),fetchedAt:z.string().datetime()});
const fmt=new Intl.NumberFormat("th-TH",{maximumFractionDigits:2});
const N="020438",B="0239E8",BG="F4F6FB",M="485775",LINE="DCE5F7",W="FFFFFF";
type Scope={account:string;currency:string|null;timezone:string|null;shop:string};
export async function collectCreatorLivePowerPoint(filters:PerformanceFilters,scope:Scope){
 if(!filters.advertiserId)throw Error("เลือกบัญชีโฆษณา Creator");
 const ranges=reportRanges(filters.current),signal=AbortSignal.timeout(155000);
 const campaign=(range:typeof ranges.current)=>request(campaigns,"Creator LIVE Performance",()=>http.get("/performance/live/campaigns",{signal,timeout:120000,params:{advertiserId:filters.advertiserId,storeId:"0",mode:"creator",...range}}));
 const daily=()=>request(days,"Creator LIVE Daily Trend",()=>http.get("/performance/live/creator-trend",{signal,timeout:120000,params:{advertiserId:filters.advertiserId,...ranges.current}}));
 const [a,b,c]=await Promise.allSettled([campaign(ranges.current),campaign(ranges.comparison),daily()]);
 if(a.status!=="fulfilled"||!Object.values(a.value.totals).some(v=>v!==null))throw Error("TikTok ไม่คืนข้อมูล Creator LIVE ในช่วงนี้");
 const now=a.value,prev=b.status==="fulfilled"?b.value:undefined,trend=c.status==="fulfilled"?c.value:undefined;
 const incomplete=!prev||!trend||Object.values(now.totals).some(v=>v===null)||Object.values(prev?.totals??{}).some(v=>v===null);
 const pages:ReportPage[]=[];let page:ReportPage;
 function box(x:number,y:number,w:number,h:number,color:string,round=false){page.elements.push({kind:"box",x,y,w,h,color,round});}
 function t(x:number,y:number,w:number,h:number,text:string,size=12,color=N,bold=false){page.elements.push({kind:"text",x,y,w,h,text,size,color,bold});}
 function start(id:string,title:string){page={id,background:BG,elements:[]};pages.push(page);box(0,0,720,4,B);t(36,19,650,20,"WHALEBUDDY / CONTINUOUS ADS · CREATOR LIVE",11,B,true);t(36,47,648,35,title,26,N,true);t(36,89,648,21,scope.account+" | "+ranges.current.from+" – "+ranges.current.to,12,M);}
 function footer(text:string){box(36,372,648,1,LINE);t(36,376,648,20,text,9,M);}
 const v=(n:number|null|undefined,unit="")=>n==null?"ไม่พบข้อมูล":fmt.format(n)+unit;
 const money=(n:number|null|undefined)=>v(n,scope.currency?" "+scope.currency:"");
 start("creator_live_overview","Continuous Ads · Creator LIVE");
 const columns=[{key:"spend" as const,label:"Cost",format:money},{key:"gmv" as const,label:"Gross Revenue",format:money},{key:"orders" as const,label:"SKU Orders",format:v},{key:"roi" as const,label:"ROI",format:(x:number|null|undefined)=>v(x,"×")}];
 columns.forEach((d,i)=>{const x=36+i*164;box(x,128,153,115,W,true);t(x+9,140,135,19,d.label,12,M);t(x+9,164,135,35,d.format(now.totals[d.key]),19,N,true);t(x+9,205,135,20,"ก่อนหน้า "+d.format(prev?.totals[d.key]),10,M);});
 t(36,266,646,26,"เปรียบเทียบช่วงก่อนหน้า: "+ranges.comparison.from+" – "+ranges.comparison.to,12,M);
 t(36,304,646,26,"ขอบเขตบัญชี Creator (All shops) · "+now.campaigns.length+" แคมเปญ",14,N,true);
 footer("ข้อมูลจริง TikTok · ไม่ใช้ยอดรายร้าน · ข้อมูลไม่ครบแสดงตามจริง");
 const rows=trend?.days??[];
 for(let offset=0;offset<Math.max(1,rows.length);offset+=11){
   start("creator_daily_"+offset,"แนวโน้ม LIVE รายวัน");
   const headers=["วันที่","Cost","Gross Revenue","SKU Orders","ROI","LIVE Views"];
   const xs=[36,143,260,390,510,590],ws=[103,113,126,116,76,93];box(36,119,648,23,B,true);headers.forEach((text,i)=>t(xs[i]!,122,ws[i]!,16,text,10,W,true));
   rows.slice(offset,offset+11).forEach((r,i)=>{const y=146+i*19;box(36,y,648,18,i%2?W:"E8EEF8");[r.date,money(r.spend),money(r.gmv),v(r.orders),v(r.roi,"×"),v(r.views)].forEach((text,j)=>t(xs[j]!,y,ws[j]!,18,text,9,N));});
   if(!rows.length)t(36,178,648,24,"TikTok ไม่ส่งข้อมูลรายวัน",12,M);
   footer("— หรือ ไม่พบข้อมูล ไม่ใช่ 0 · All shops · ไม่รวม Shop LIVE");
 }
 for(let offset=0;offset<Math.max(1,now.campaigns.length);offset+=10){
   start("creator_campaigns_"+offset,"แคมเปญ Continuous Ads · Creator");
   const xs=[36,267,355,466,570,629],ws=[225,84,108,100,55,53],headers=["แคมเปญ","สถานะ","Cost","Gross Revenue","Orders","ROI"];
   box(36,119,648,23,B,true);headers.forEach((text,i)=>t(xs[i]!,122,ws[i]!,16,text,10,W,true));
   now.campaigns.slice(offset,offset+10).forEach((r,i)=>{const y=146+i*22;box(36,y,648,21,i%2?W:"E8EEF8");[r.name+" ("+r.id+")",r.status||"—",money(r.values.spend),money(r.values.gmv),v(r.values.orders),v(r.values.roi,"×")].forEach((text,j)=>t(xs[j]!,y,ws[j]!,20,text,9,N));});
   if(!now.campaigns.length)t(36,178,648,24,"TikTok ไม่ส่งรายการแคมเปญ",12,M);
   footer("ขอบเขต Creator LIVE เท่านั้น · สถานะแคมเปญจาก TikTok ไม่ใช่สถานะกำลังไลฟ์");
 }
 return {pages,incomplete};
}
