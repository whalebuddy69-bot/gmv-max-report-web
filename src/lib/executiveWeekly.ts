
import type { CreativeCovers, DateRange, PerformanceReport, AdsComparisonBasis, RankEntry, Section } from "@/api/performance";
import type { LiveCreatorDay } from "@/api/liveDaily";
import type { ReportPage, ReportSources, WeeklyInput, reportRanges } from "./weeklySlides";

import { displayCampaigns, effectiveObjective, funnelStage, positiveRatio, summarizeFunnel, type ReportCampaign } from "./reportFunnel";

export type ExecutiveInput=Omit<WeeklyInput,"breakdown"|"ranges"|"week"|"month">&{
  ranges:ReturnType<typeof reportRanges>;
  current:ReportSources;
  previous:ReportSources;
  adsCampaigns?:{current?:ReportCampaign[];previous?:ReportCampaign[]};
  liveCreators?:LiveCreatorDay[];
  section?:Section;
  adsComparisonBasis?:AdsComparisonBasis;
  creativeCovers?:CreativeCovers|null;
  ranking?:{products:RankEntry[];creators:RankEntry[];creatorStatus:"available"|"partial"|"unavailable";creatorCoverage?:{unidentifiedVideos?:number}};
};
const N="020438", B="0239E8", BG="F4F6FB", W="FFFFFF", M="485775", LINE="DCE5F7", LIGHT="B6CEFA";
const nf=new Intl.NumberFormat("th-TH",{maximumFractionDigits:2});
const df=new Intl.DateTimeFormat("th-TH",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const day=86400000;
const days=(period:DateRange)=>Math.round((Date.parse(period.to)-Date.parse(period.from))/day)+1;
const date=(d:string)=>df.format(new Date(d));
const span=(r:DateRange)=>r.from===r.to?date(r.from):date(r.from)+" ถึง "+date(r.to);
const short=(s:string,n:number)=>s.length>n?s.slice(0,n-1)+"…":s;
const metric=(s:PerformanceReport|undefined,k:string)=>s?.current.totals[k]??null;
const ratio=(a:number|null,b:number|null)=>a!=null&&b!=null&&b>0?a/b:null;
function coveredTotal(s:PerformanceReport|undefined,k:string,r:DateRange){
  if(s?.cohortCount!=null)return metric(s,k);
  const rows=s?.current.days.filter(x=>x.date>=r.from&&x.date<=r.to&&x.values[k]!=null);
  return new Set(rows?.map(row=>row.date)).size===days(r)?metric(s,k):null;
}
export function renderExecutiveWeekly(d:ExecutiveInput):ReportPage[]{
  const pages:ReportPage[]=[];
  let p:ReportPage;
  const pageTotal=d.creativeCovers===undefined?5:7;
  const box=(x:number,y:number,w:number,h:number,color:string,round=false)=>{if(w>0&&h>0)p.elements.push({kind:"box",x,y,w,h,color,round});};
  const t=(x:number,y:number,w:number,h:number,text:string,size=12,color=N,bold=false,url?:string)=>p.elements.push({kind:"text",x,y,w,h,text,size,color,bold,...(url?{url}:{})});
  const money=(v:number|null|undefined)=>v==null?"ไม่มีข้อมูล":nf.format(v)+(d.currency?" "+d.currency:"");
  const num=(v:number|null|undefined,unit="")=>v==null?"ไม่มีข้อมูล":nf.format(v)+unit;
  const sales=(s:PerformanceReport|undefined)=>metric(s,"gmv");
  const cost=(s:PerformanceReport|undefined)=>metric(s,"spend");
  const roi=(s:PerformanceReport|undefined)=>ratio(sales(s),cost(s));
  const wi=d.ranges.current;
  const prior=d.ranges.comparison;
  const comparisonDates="ช่วงที่เลือก: "+span(wi)+"  |  ช่วงก่อนหน้า: "+span(prior);
  const adsBasisLabel=d.adsComparisonBasis==="current-campaigns"?"Ads Manager: เทียบชุดแคมเปญเดียวกัน":"Ads Manager: ข้อมูลย้อนหลังทั้งบัญชี";
  const provisional=d.isProvisional?" · รวมวันนี้ ตัวเลขยังเปลี่ยนได้":"";
  function start(id:string,label:string,title:string,sub=span(wi)){
    p={id,background:BG,elements:[]};pages.push(p);
    box(0,0,720,4,B);
    t(40,19,594,24,"WHALEBUDDY   /   "+label,11,B,true);
    t(647,19,35,24,"0"+pages.length+" / 0"+pageTotal,9,M,true);
    t(40,46,640,36,title,27,N,true);
    t(40,90,640,24,sub,11,M);
  }
  function foot(s:string){box(40,372,640,1,LINE);t(40,376,640,21,s,9,M);}
  function creativeSlide(id:string, section:"ads"|"product") {
    const group=d.creativeCovers?.[section];
    const ads=section==="ads";
    start(id,ads?"ADS MANAGER":"PRODUCT GMV MAX","Creative Breakdown",
      span(wi)+"  |  "+(ads?"Top 3 ตาม Impressions":"Top 3 ตามยอดขายจากคลิป"));
    if(group?.status!=="confirmed"){
      t(40,185,640,72,"ยังยืนยันอันดับคลิปจาก TikTok ไม่ได้สำหรับช่วงที่เลือก",16,M);
      return;
    }
    const verifiedSnapshot = group.cachedAt ? " · อันดับจากข้อมูลที่ตรวจไว้ "+new Intl.DateTimeFormat("th-TH",{dateStyle:"short",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(new Date(group.cachedAt))+" (ไม่ใช่ข้อมูลสด)" : "";
    const visible=group.clips.filter(clip=>clip.cover&&clip.link).length;
    for(const {rank,cover,link} of group.clips){
      if(!link)continue;
      const x=40+(rank-1)*217;
      if(!ads){
        box(x,125,206,229,W,true);
        if(!cover){
          t(x+8,213,190,24,"ยังไม่มีภาพปกจาก TikTok",11,M);
        }else{
          const scale=Math.min(190/cover.width,196/cover.height);
          const w=cover.width*scale,h=cover.height*scale;
          p.elements.push({kind:"picture",x:x+(206-w)/2,y:130+(196-h)/2,w,h,
            data:cover.mime+";base64,"+cover.base64,url:link});
        }
        t(x+8,328,190,22,"เปิดคลิปอันดับ "+rank+" บน TikTok",11,B,true,link);
        continue;
      }
      if(!cover){t(x,216,206,24,"เปิดคลิปอันดับ "+rank+" บน TikTok",11,B,true,link);continue;}
      box(x,125,206,229,W,true);
      const scale=Math.min(190/cover.width,213/cover.height);
      const w=cover.width*scale,h=cover.height*scale;
      p.elements.push({kind:"picture",x:x+(206-w)/2,y:125+(229-h)/2,w,h,
        data:cover.mime+";base64,"+cover.base64,url:link});
    }
    if(!group.clips.length){
      t(40,185,640,72,ads?"ไม่พบคลิปที่มี Impressions ในช่วงที่เลือก":"ไม่พบคลิปที่มียอดขายในช่วงที่เลือก",16,M);
    }else{
      const missing=group.clips.filter(clip=>!clip.cover||!clip.link);
      const notice=missing.map(clip=>"อันดับ "+clip.rank+(clip.link?" ไม่มีภาพปก":" ไม่มีลิงก์คลิปที่ยืนยันได้"));
      foot((visible?"กดภาพปกเพื่อเปิดคลิปบน TikTok":"ยังไม่มีภาพปกพร้อมลิงก์ที่แสดงได้")+
        (notice.length?" · "+notice.join(" · "):"")+verifiedSnapshot);
    }
  }
  function card(x:number,y:number,w:number,title:string,v:string,note:string){
    box(x,y,w,73,W,true);t(x+9,y+4,w-18,18,title,10,M,true);
    t(x+9,y+24,w-18,24,v,17,N,true);t(x+9,y+48,w-18,20,note,9,B);
  }
  function surface(x:number,y:number,w:number,h:number,title:string){
    box(x,y,w,h,W,true);t(x+10,y+4,w-20,21,title,12,N,true);
  }
  function table(x:number,y:number,cols:number[],heads:string[],rows:{cells:string[];url?:string;delta?:number|null}[],rh=23){
    const width=cols.reduce((a,b)=>a+b,0);
    box(x,y,width,22,N,true);
    let xx=x;
    heads.forEach((h,i)=>{t(xx+6,y,(cols[i] ?? 0)-12,22,h,9.6,W,true);xx+=(cols[i] ?? 0);});
    rows.forEach((r,i)=>{
      const yy=y+24+i*rh;
      box(x,yy,width,rh-1,i%2===0?W:"EAF0FE",true);
      let xx=x;
      r.cells.forEach((c,j)=>{
        const link=j===r.cells.length-1?r.url:undefined;
        const color=link||j===r.cells.length-1&&r.delta!=null&&r.delta>0?B:j===r.cells.length-1&&r.delta!=null&&r.delta<0?"9B3527":N;
        t(xx+6,yy,(cols[j] ?? 0)-12,rh-1,c,9.8,color,j===0||Boolean(link),link);
        xx+=(cols[j] ?? 0);
      });
    });
  }
  function chart(x:number,y:number,w:number,h:number,s:PerformanceReport|undefined,heading:string){
    const count=days(wi), bucketSize=Math.ceil(count/7);
    surface(x,y,w,h,bucketSize===1?heading:heading.replace("รายวัน"," · กลุ่มละไม่เกิน "+bucketSize+" วัน"));
    const keyed=new Map(s?.current.days.map(z=>[z.date,z.values.gmv??null])??[]);
    const points=Array.from({length:Math.ceil(count/bucketSize)},(_,i)=>{
      const from=i*bucketSize, length=Math.min(bucketSize,count-from);
      const dates=Array.from({length},(_,j)=>new Date(Date.parse(wi.from)+(from+j)*day).toISOString().slice(0,10));
      const values=dates.map(d=>keyed.get(d));
      const value=values.every(v=>v!=null)?values.reduce<number>((sum,v)=>sum+(v??0),0):null;
      const label=dates[0]?.slice(5).split("-").reverse().join("/")??"";
      return {label,value};
    });
    const max=Math.max(1,...points.map(p=>p.value??0)), step=(w-24)/points.length, bottom=y+h-22;
    box(x+12,bottom,w-24,1,LINE);
    points.forEach(({label,value},i)=>{
      const xx=x+12+i*step, barWidth=Math.min(38,step*.55);
      if(value!=null&&value>0){const barHeight=(h-52)*value/max;box(xx+(step-barWidth)/2,bottom-barHeight,barWidth,barHeight,value===max?B:LIGHT,true);}
      t(xx+1,bottom+3,step-2,16,label+(value==null?" · —":""),8,M,true);
    });
  }
  const product=d.current.product,live=d.current.live;

  const campaigns=d.adsCampaigns?.current, before=d.adsCampaigns?.previous;
  const aware=summarizeFunnel(campaigns,"awareness");
  const middleGroup=summarizeFunnel(campaigns,"video").count?"video":
    summarizeFunnel(campaigns,"traffic").count?"traffic":
    summarizeFunnel(campaigns,"interaction").count?"interaction":"video";
  const middle=summarizeFunnel(campaigns,middleGroup);
  const prevAware=summarizeFunnel(before,"awareness"), prevMiddle=summarizeFunnel(before,middleGroup);
  const delta=(cur:number|null,prv:number|null)=>{
    const p=positiveRatio(cur,prv);
    if(p==null||d.isProvisional)return "เทียบไม่ได้";
    const change=(p-1)*100;
    if(Math.abs(change)<.05)return "0%";
    return (change>0?"↑ +":"↓ −")+new Intl.NumberFormat("th-TH",{maximumFractionDigits:1}).format(Math.abs(change))+"%";
  };
  const metricCount=(n:number|null)=>n==null?"—":nf.format(n);
  const unitPrice=(n:number|null)=>n==null?"—":new Intl.NumberFormat("th-TH",{minimumFractionDigits:2,maximumFractionDigits:4}).format(n)+(d.currency?" "+d.currency:"");
  const metricMoney=(n:number|null)=>n==null?"—":money(n);
  const funnelShape=(x:number,y:number,w:number,h:number,color:string)=>p.elements.push({kind:"box",x,y,w,h,color,round:false,funnel:true});
  start("wb_overview","FUNNEL OVERVIEW","ภาพรวม: จากคนเห็นโฆษณาถึงยอดขาย");
  t(40,116,180,18,"เส้นทางลูกค้า",11,B,true);
  t(227,116,420,18,"ผลลัพธ์แต่ละช่วง",11,B,true);
  const bands=[
    {x:40,y:140,w:168,h:61,color:LIGHT,ink:N,title:"01  AWARENESS",subtitle:"การรับรู้"},
    {x:52,y:207,w:144,h:63,color:B,ink:W,title:"02  CONSIDERATION",subtitle:"ความสนใจ"},
    {x:62,y:276,w:124,h:84,color:N,ink:W,title:"03  CONVERSION",subtitle:"ยอดขาย"}
  ];
  for(const band of bands){
    funnelShape(band.x,band.y,band.w,band.h,band.color);
    t(band.x+16,band.y+14,band.w-31,17,band.title,9.1,band.ink,true);
    t(band.x+20,band.y+32,band.w-40,15,band.subtitle,9.3,band.ink);
  }
  function upperCard(y:number,s:typeof aware){
    box(227,y,453,60,W,true);
    const fields=[[s===middle?"ค่าแอดในกลุ่มนี้":"ค่าโฆษณา",metricMoney(s.spend)],[s.label,metricCount(s.result)],[s.cost,unitPrice(s.unitCost)]];
    fields.forEach(([label,value],i)=>{
      const px=239+i*147;
      t(px,y+7,142,16,label??"",9,M,true);
      t(px,y+23,142,27,value??"—",19,N,true);
    });
  }
  upperCard(140,aware);upperCard(207,middle);
  box(227,276,453,84,W,true);
  const gx=[239,404,514,626], gw=[163,109,111,49];
  ["GMV Max","ค่าโฆษณา","ยอดขาย","ROI"].forEach((v,i)=>t(gx[i]!,281,gw[i]!,16,v,9,M,true));
  box(239,301,427,1,LINE);
  for(const [i,label,report] of [[0,"Product",product],[1,"LIVE",live]] as const){
    [label,metricMoney(cost(report)),metricMoney(sales(report)),roi(report)==null?"—":nf.format(roi(report)!)+"×"].forEach((v,j)=>t(gx[j]!,306+i*23,gw[j]!,20,v,12,j===3?B:N,true));
  }
  foot((!campaigns?"ไม่มีข้อมูลแคมเปญ Ads Manager ในช่วงนี้ · ":"")+"ค่าแอด GMV Max แยกตามแหล่ง · กรวยแสดงลำดับ ไม่ใช่อัตราการเปลี่ยนผ่าน"+provisional);

  start("wb_ads","ADS MANAGER DETAIL","แคมเปญไหนทำผลลัพธ์อะไรได้บ้าง",comparisonDates);
  function adsCard(x:number,s:typeof aware,before:typeof aware,heading:string){
    box(x,121,313,58,W,true);
    t(x+10,128,294,17,heading,9.5,B,true);
    t(x+10,149,230,21,metricCount(s.result)+"  "+s.label,14,N,true);
    const change=delta(s.result,before.result);
    t(x+244,150,66,19,change,11,change==="เทียบไม่ได้"?M:B,true);
  }
  adsCard(40,aware,prevAware,"UPPER  /  AWARENESS");
  adsCard(367,middle,prevMiddle,"MIDDLE  /  CONSIDERATION");
  const shown=displayCampaigns(campaigns);
  const campaignCount=new Set(campaigns?.map(r=>r.id)??[]).size;
  t(40,185,640,25,campaignCount>shown.length?
    "แสดง "+shown.length+" จาก "+campaignCount+" แคมเปญ เน้นรายการค่าแอดสูงและให้เห็นทั้ง Upper / Middle":"ผลลัพธ์ตาม Objective ของแต่ละแคมเปญ",11,B,true);
  table(40,214,[59,164,110,134,76,97],["Funnel","แคมเปญ","Objective","ผลลัพธ์","ค่าแอด","ต้นทุน / ผลลัพธ์"],shown.map(row=>{
    const def=effectiveObjective(row);
    const result=def?row.values[def.key]??null:null;
    const adSpend=row.values.spend??null;
    return {cells:[funnelStage(row),short(row.name,34),short(row.objective.replace(/_/g," ")||"—",20),
      result==null?"—":metricCount(result)+" "+(def?.key==="views6s"?"ดู 6 วิ":def?.label??""),
      metricMoney(adSpend),def?unitPrice(positiveRatio(adSpend,result,def.unit))+(def.unit===1000&&result!=null&&result>0&&adSpend!=null?" CPM":""):"—"]};
  }),25);
  if(!shown.length)t(48,246,623,45,campaigns?"ไม่พบแคมเปญที่มีผลในช่วงที่เลือก":"ดึงข้อมูลแคมเปญไม่ได้ในรอบนี้",13,M);
  foot(d.isProvisional?"รวมวันปัจจุบัน: ยังไม่คำนวณ % · — = ไม่มีข้อมูล":"การ์ด Middle เทียบผลลัพธ์ประเภทเดียวกันเท่านั้น · — = ไม่มีข้อมูลหรือไม่มีผลลัพธ์ที่เทียบได้");

  if(d.creativeCovers!==undefined) creativeSlide("wb_ads_creatives","ads");

  start("wb_products","PRODUCT GMV MAX","ยอดขายสินค้าและ Creator ที่ทำยอดสูงสุด");
  card(40,120,207,"ยอดขายสินค้า",money(sales(product)),num(metric(product,"orders")," ออเดอร์ SKU"));
  card(256,120,207,"ค่าโฆษณา",money(cost(product)),"Product GMV Max เท่านั้น");
  card(472,120,208,"ยอดขายต่อค่าแอด (ROI)",num(roi(product)," เท่า"),"ยอดขาย ÷ ค่าโฆษณา");
  chart(40,204,269,151,product,"ยอดขายสินค้ารายวัน");
  const products=(d.ranking?.products??[]).filter(x=>(x.grossRevenue??0)>0).slice(0,3);
  const creators=(d.ranking?.creators??[]).filter(x=>(x.grossRevenue??0)>0).slice(0,3);
  surface(319,204,361,73,"Top 3 สินค้า");
  products.forEach((z,i)=>{t(330,227+i*14,228,14,(i+1)+". "+short(z.name,35),9.5,N,true);t(566,227+i*14,106,14,money(z.grossRevenue),9.4,B,true);});
  if(!products.length)t(330,228,330,22,"ไม่พบอันดับสินค้าที่มีข้อมูลในช่วงนี้",10,M);
  surface(319,283,361,82,"Top 3 Creator · รวมยอดทุกคลิป");
  creators.forEach((z,i)=>{
    t(330,307+i*15,150,14,(i+1)+". "+short(z.name,24),9.4,N,true);
    t(487,307+i*15,107,14,money(z.grossRevenue),9.3,B,true);
    const url=z.videoId&&/^\d{1,24}$/.test(z.videoId)?"https://www.tiktok.com/player/v1/"+z.videoId:undefined;
    t(596,307+i*15,77,14,url?"ดูคลิปยอดสูงสุด":"ไม่มีลิงก์",9.1,url?B:M,Boolean(url),url);
  });
  const partial=d.ranking?.creatorStatus!=="available"||(d.ranking?.creatorCoverage?.unidentifiedVideos??0)>0;
  if(!creators.length)t(330,307,330,25,"ไม่มีข้อมูล Creator ที่ยืนยันได้ในช่วงนี้",10,M);
  foot((partial?"อันดับ Creator จากข้อมูลที่ยืนยันได้เท่านั้น ข้อมูลบางส่วนไม่ครบ":"อันดับ Creator จากยอดขายรวม ลิงก์คือคลิปที่ทำยอดสูงสุดของแต่ละคน")+provisional);

  if(d.creativeCovers!==undefined) creativeSlide("wb_product_creatives","product");

  start("wb_live","LIVE GMV MAX","ยอดขายจากไลฟ์และความคุ้มค่าค่าแอด");
  card(40,120,207,"ยอดขาย LIVE",money(sales(live)),num(metric(live,"orders")," ออเดอร์ SKU"));
  card(256,120,207,"ค่าโฆษณา LIVE",money(cost(live)),"LIVE GMV Max เท่านั้น");
  card(472,120,208,"ยอดขายต่อค่าแอด (ROI)",num(roi(live)," เท่า"),"ยอดขาย ÷ ค่าโฆษณา");
  chart(40,205,417,154,live,"ยอดขาย LIVE รายวัน");
  const peak=live?.current.days.filter(x=>x.date>=wi.from&&x.date<=wi.to&&(x.values.gmv??0)>0).sort((a,b)=>(b.values.gmv??0)-(a.values.gmv??0))[0];
  box(467,205,213,154,N,true);
  t(480,218,189,22,"วันที่ยอดขาย LIVE สูงสุด",12,LIGHT,true);
  t(480,249,189,24,peak?date(peak.date):"ไม่มีข้อมูล",13,W,true);
  t(480,271,189,23,peak?money(peak.values.gmv):"—",14,W,true);
  const liveByCreator=new Map<string,{name:string;gmv:number|null}>();
  for(const r of d.liveCreators??[]) {
    if(!r.creator||r.day<wi.from||r.day>wi.to) continue;
    const was=liveByCreator.get(r.key);
    liveByCreator.set(r.key,{name:r.creator,gmv:r.gmv==null||was?.gmv===null?null:(was?.gmv??0)+r.gmv});
  }
  const named=[...liveByCreator.values()].filter(x=>(x.gmv??0)>0).sort((a,b)=>(b.gmv??0)-(a.gmv??0)).slice(0,3);
  t(480,296,189,13,named.length?"Creator LIVE ที่ยืนยันชื่อได้":"ไม่มีข้อมูลชื่อ Creator LIVE ที่ยืนยันได้",9,LIGHT,true);
  named.forEach((r,i)=>t(480,310+i*13,189,13,short(r.name,17)+" · "+money(r.gmv),8.9,W));
  foot("TikTok MCP · LIVE GMV Max ระดับร้าน · — = TikTok ไม่ส่งข้อมูล"+provisional);

  start("wb_comparison","PERIOD COMPARISON","เทียบผลงานกับช่วงก่อนหน้า",comparisonDates);
  const comparisons:{label:string;section:Section;k:"gmv"|"spend"|"roi"}[]=[
    {label:"Ads Manager · ค่าโฆษณา",section:"ads",k:"spend"},
    {label:"Product · ยอดขาย",section:"product",k:"gmv"},
    {label:"Product · ROI",section:"product",k:"roi"},
    {label:"LIVE · ยอดขาย",section:"live",k:"gmv"},
    {label:"LIVE · ROI",section:"live",k:"roi"}
  ];
  const get=(source:ReportSources,section:Section,k:"gmv"|"spend"|"roi",period:DateRange)=>{
    const report=source[section];
    return k==="roi"?ratio(coveredTotal(report,"gmv",period),coveredTotal(report,"spend",period)):coveredTotal(report,k,period);
  };
  table(40,134,[225,137,145,133],["ตัวชี้วัด","ช่วงที่เลือก","ช่วงก่อนหน้า","เปลี่ยนแปลง"],
    comparisons.filter(item=>!d.section||item.section===d.section).map(({label,section,k})=>{
      const a=get(d.current,section,k,wi),b=get(d.previous,section,k,prior);
      const fmt=k==="roi"?(v:number|null)=>num(v," เท่า"):money;
      const delta=!d.isProvisional&&a!=null&&b!=null&&b>0?(a/b-1)*100:null;
      const shown=delta==null?"เทียบไม่ได้":Math.abs(delta)<0.005?"0%":(delta>0?"↑ +":"↓ −")+nf.format(Math.abs(delta))+"%";
      return {cells:[label,fmt(a),fmt(b),shown],delta};
    }),31);
  t(40,322,640,34,"เทียบยอดรวมช่วงละ "+d.ranges.days+" วัน · ไม่คำนวณ % เมื่อข้อมูลไม่ครบหรือช่วงก่อนหน้าเป็นศูนย์",10,M);
  foot((!d.section||d.section==="ads"?adsBasisLabel+" · ":"")+"ROI เทียบจากยอดขาย ÷ ค่าโฆษณาของแต่ละช่วง"+provisional);
  if(!d.section)return pages;
  const ids={ads:["wb_ads","wb_ads_creatives"],product:["wb_products","wb_product_creatives"],live:["wb_live"]}[d.section];
  const active=pages.filter(page=>ids.includes(page.id)||page.id==="wb_comparison");
  const labels={ads:"Ads Manager",product:"Product GMV Max",live:"LIVE GMV Max"};
  const cover:ReportPage={id:"wb_section_cover",background:BG,elements:[
    {kind:"box",x:0,y:0,w:720,h:4,color:B,round:false},
    {kind:"text",x:40,y:60,w:640,h:32,color:B,size:14,bold:true,text:"WHALEBUDDY"},
    {kind:"text",x:40,y:113,w:640,h:60,color:N,size:34,bold:true,text:labels[d.section]},
    {kind:"text",x:40,y:184,w:640,h:25,color:M,size:14,bold:false,text:d.section==="ads"?d.account:d.shop},
    {kind:"text",x:40,y:218,w:640,h:30,color:M,size:12,bold:false,text:comparisonDates},
  ]};
  return [cover,...active].map((page,i,list)=>({...page,elements:page.elements.map(element=>
    element.kind==="text"&&/^0\d \/ 0\d$/.test(element.text)?{...element,text:"0"+(i+1)+" / 0"+list.length}:element)}));

}
