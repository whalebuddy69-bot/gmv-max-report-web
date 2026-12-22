import {z} from "zod";
import {http,request} from "@/api/client";
import type {PerformanceFilters} from "@/api/performance";
import {reportRanges,type ReportPage} from "./weeklySlides";
import {validCreatorName,resolveCreatorNames} from "./creatorIdentityNames";
const number=z.number().nullable();
const metric=z.object({spend:number,gmv:number,orders:number,roi:number});
const campaigns=z.object({mode:z.literal("creator"),totals:metric,campaigns:z.array(z.object({id:z.string(),name:z.string(),status:z.string(),values:metric,settings:z.object({accountName:z.string().nullable(),identityId:z.string().nullable().optional()}).optional()})),fetchedAt:z.string().datetime()});
const days=z.object({mode:z.literal("creator"),days:z.array(z.object({date:z.string(),spend:number,gmv:number,orders:number,roi:number,cpo:number,views:number,hasRows:z.boolean()})),fetchedAt:z.string().datetime()});
const fmt=new Intl.NumberFormat("th-TH",{maximumFractionDigits:2});
const N="020438",B="0239E8",BG="F4F6FB",M="485775",LINE="DCE5F7",W="FFFFFF";
type Scope={account:string;currency:string|null;timezone:string|null;shop:string};
export async function collectCreatorLivePowerPoint(filters:PerformanceFilters,scope:Scope){
 if(!filters.advertiserId)throw Error("เลือกบัญชีโฆษณา Creator");
 const ranges=reportRanges(filters.current),signal=AbortSignal.timeout(155000);
 const campaign=(range:typeof ranges.current)=>request(campaigns,"Creator LIVE Performance",()=>http.get("/performance/live/campaigns",{signal,timeout:120000,params:{advertiserId:filters.advertiserId,storeId:"0",mode:"creator",...range}}));
 const daily=()=>request(days,"Creator LIVE Daily Trend",()=>http.get("/performance/live/creator-trend",{signal,timeout:120000,params:{advertiserId:filters.advertiserId,...ranges.current}}));
 const [a,c]=await Promise.allSettled([campaign(ranges.current),daily()]);
 if(a.status!=="fulfilled"||!Object.values(a.value.totals).some(v=>v!==null))throw Error("TikTok ไม่คืนข้อมูล Creator LIVE ในช่วงนี้");
 return renderCreatorLivePowerPoint({...a.value,campaigns:resolveCreatorNames(filters.advertiserId,a.value.campaigns)},c.status==="fulfilled"?c.value:undefined,scope,filters.current);
}
export function renderCreatorLivePowerPoint(now:z.infer<typeof campaigns>,trend:z.infer<typeof days>|undefined,scope:Scope,period:PerformanceFilters["current"]){
 const ranges=reportRanges(period);
 const paid=now.campaigns.filter(r=>r.values.spend!=null&&r.values.spend>0).sort((a,b)=>(b.values.spend??0)-(a.values.spend??0));
 const ranked=[...paid].filter(r=>r.values.gmv!=null).sort((a,b)=>(b.values.gmv??0)-(a.values.gmv??0)||(b.values.roi??-Infinity)-(a.values.roi??-Infinity)||a.id.localeCompare(b.id)).slice(0,3);
 const byDate=new Map(trend?.days.map(v=>[v.date,v])??[]);
 const rows=Array.from({length:ranges.days},(_,i)=>{const date=new Date(Date.parse(period.from)+i*86400000).toISOString().slice(0,10);return {date,data:byDate.get(date)};});
 const missing=(v:z.infer<typeof metric>)=>v.spend==null||v.gmv==null||v.orders==null||(v.roi==null&&v.spend!==0);
 const incomplete=!trend||missing(now.totals)||rows.some(r=>!r.data?.hasRows||missing(r.data))||now.campaigns.some(r=>r.values.spend==null)||paid.some(r=>!validCreatorName(r.settings?.accountName)||missing(r.values));
 const pages:ReportPage[]=[];let page:ReportPage;
 function box(x:number,y:number,w:number,h:number,color:string,round=false){page.elements.push({kind:"box",x,y,w,h,color,round});}
 function t(x:number,y:number,w:number,h:number,text:string,size=12,color=N,bold=false){page.elements.push({kind:"text",x,y,w,h,text,size,color,bold});}
 function start(id:string,title:string){page={id,background:BG,elements:[]};pages.push(page);box(0,0,720,4,B);t(36,19,650,20,"WHALEBUDDY / CONTINUOUS ADS · CREATOR LIVE",11,B,true);t(36,47,648,35,title,26,N,true);t(36,89,648,21,scope.account+" | "+ranges.current.from+" – "+ranges.current.to,12,M);}
 function footer(text:string){box(36,372,648,1,LINE);t(36,376,648,20,text,9,M);}
 const v=(n:number|null|undefined,unit="")=>n==null?"ไม่พบข้อมูล":fmt.format(n)+unit;
 const money=(n:number|null|undefined)=>v(n,scope.currency?" "+scope.currency:"");
 start("creator_live_overview","Creator LIVE · แนวโน้มรายวัน");
 const columns=[{key:"spend" as const,label:"Cost",format:money,color:B},{key:"gmv" as const,label:"Gross Revenue",format:money,color:"008579"},{key:"orders" as const,label:"SKU Orders",format:v,color:"7555C6"},{key:"roi" as const,label:"ROI",format:(x:number|null|undefined)=>v(x,"×"),color:"D98A27"}];
 const compact=new Intl.NumberFormat("en",{notation:"compact",maximumFractionDigits:1});
 // KPI cards and four lines on ONE shared daily timeline (independent, color-coded axes).
 const cpo=now.totals.spend!=null&&now.totals.orders!=null&&now.totals.orders>0?now.totals.spend/now.totals.orders:null;
 const summary=[...([columns[0]!,columns[2]!,columns[1]!,columns[3]!].map(d=>({label:d.label,color:d.color,value:d.key==="roi"&&now.totals.spend===0?"N/A":d.format(now.totals[d.key])}))),{label:"Cost per Order",color:"64748B",value:now.totals.orders===0?"N/A":money(cpo)}];
 summary.forEach((d,i)=>{
   const x=36+i*131;
   box(x,112,124,52,W,true);box(x+8,121,6,6,d.color);
   t(x+18,116,103,17,d.label,10,M,true);
   t(x+8,135,108,22,d.value,d.value.length>15?11.5:d.value.length>12?12.5:14,N,true);
 });
 box(36,172,648,191,W,true);
 const gx=120,gy=191,gw=479,gh=139;
 const positions=[{x:43,axis:82},{x:84,axis:120},{x:604,axis:599},{x:645,axis:640}];
 const nice=(n:number)=>{if(n<=0)return 1;const p=10**Math.floor(Math.log10(n));const a=n/p;return (a<=1?1:a<=2?2:a<=5?5:10)*p;};
 for(const frac of [0,.25,.5,.75,1])box(gx,gy+gh*frac,gw,.55,LINE);
 const line=(x1:number,y1:number,x2:number,y2:number,color:string,width:number)=>{
   page.elements.push({kind:"line",x:Math.min(x1,x2),y:Math.min(y1,y2),w:Math.max(.001,Math.abs(x2-x1)),h:Math.max(.001,Math.abs(y2-y1)),color,stroke:width,flipV:y2<y1});
 };
 const dot=(x:number,y:number,color:string,r=2.15)=>page.elements.push({kind:"dot",x:x-r,y:y-r,w:2*r,h:2*r,color});
 const xAt=(i:number)=>rows.length===1?gx+gw/2:gx+i*gw/(rows.length-1);
 let any=false;
 columns.forEach((d,i)=>{
   const values=rows.map(r=>r.data?.hasRows?r.data[d.key]:null);
   const known=values.filter((n):n is number=>n!=null);
   const rawMax=Math.max(0,...known),rawMin=Math.min(0,...known),step=nice((rawMax-rawMin)/4);
   const min=Math.floor(rawMin/step)*step,max=Math.max(min+step*4,Math.ceil(rawMax/step)*step),span=max-min;
   const axis=positions[i]!;
   for(const frac of [0,.25,.5,.75,1]){
     const label=compact.format(max-span*frac)+(i===3?"×":"");
     t(axis.x,gy+gh*frac-5,37,11,label,8,d.color);
   }
   box(axis.axis,gy,.65,gh,d.color);
   if(!known.length)return;any=true;
   let last:{x:number;y:number}|undefined;
   values.forEach((value,j)=>{
     if(value==null){last=undefined;return;}
     const x=xAt(j),y=gy+gh-(value-min)/span*gh;
     if(last)line(last.x,last.y,x,y,d.color,1.8);
     if(rows.length<=31||!last)dot(x,y,d.color,rows.length<=31?2.1:1.5);
     last={x,y};
   });
 });
 box(gx,gy+gh,gw,.7,M);
 const count=Math.min(6,rows.length);
 for(let j=0;j<count;j++){
   const index=count===1?0:Math.round(j*(rows.length-1)/(count-1));
   const x=xAt(index);
   t(Math.max(gx-12,Math.min(gx+gw-24,x-19)),339,38,13,rows[index]!.date.slice(5),9,M);
 }
 if(!any)t(gx+80,244,gw-160,24,"TikTok ไม่ส่งข้อมูลรายวัน",12,M,true);
 footer("All shops · เส้นแต่ละสีใช้สเกลของเมตริกนั้น · Cost/Revenue: "+(scope.currency??"สกุลเงินบัญชี")+" · ROI ไม่มีค่าเมื่อ Cost = 0");
 function campaignPage(offset:number){
   start("creator_campaigns_"+offset,offset===0?"แคมเปญที่ใช้เงินจริง":"แคมเปญที่ใช้เงินจริง (ต่อ)");
   const xs=[36,249,361,458,570,636],ws=[207,107,92,107,62,48],headers=["Campaign","TikTok Account","Cost","Gross Revenue","SKU Orders","ROI"];
   box(36,119,648,23,B,true);headers.forEach((text,i)=>t(xs[i]!,122,ws[i]!,16,text,10,W,true));
   paid.slice(offset,offset+10).forEach((r,i)=>{const y=146+i*21;box(36,y,648,20,i%2?W:"E8EEF8");[r.name,validCreatorName(r.settings?.accountName)||"ไม่พบข้อมูล",money(r.values.spend),money(r.values.gmv),v(r.values.orders),v(r.values.roi,"×")].forEach((text,j)=>t(xs[j]!,y,ws[j]!,19,text,9,N));});
   if(!paid.length)t(36,178,648,24,"ไม่พบแคมเปญที่ยืนยันว่าใช้เงินมากกว่า 0",12,M);
   footer("Cost > 0 เท่านั้น · "+paid.length+" แคมเปญ · "+(paid.length?String(offset+1)+"–"+Math.min(offset+10,paid.length):"0")+" · เรียงตาม Cost");
 }
 start("creator_top3","Top 3 Campaigns · Gross Revenue");
 t(36,113,648,19,"จัดอันดับจาก Gross Revenue สูงสุด เฉพาะแคมเปญที่ Cost > 0 · แสดง ROI ประกอบ",11,M);
 ranked.forEach((r,i)=>{
   const y=137+i*76;box(36,y,648,69,W,true);box(44,y+9,34,50,i===0?B:"DCE5F7",true);
   t(52,y+16,24,25,"#"+(i+1),18,i===0?W:N,true);
   t(90,y+3,580,17,r.name,15,N,true);t(90,y+20,580,12,validCreatorName(r.settings?.accountName)||"ไม่พบชื่อ TikTok Account",10,M);
   columns.forEach((d,j)=>{const x=90+j*145;t(x,y+34,141,12,d.label,9,M);t(x,y+46,141,19,d.format(r.values[d.key]),13,N,true);});
 });
 if(!ranked.length)t(36,178,648,24,"ไม่มีแคมเปญที่ใช้เงินและมี Gross Revenue ยืนยันได้",12,M);
 footer("ข้อมูลจริง TikTok · อันดับตาม Gross Revenue · ไม่รวมแคมเปญที่ Cost = 0 หรือไม่พบ Cost");
 campaignPage(0);
 for(let offset=10;offset<paid.length;offset+=10)campaignPage(offset);
 return {pages,incomplete};
}
