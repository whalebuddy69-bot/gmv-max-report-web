
import { describe,expect,it } from "vitest";
import { renderExecutiveWeekly, type ExecutiveInput } from "./executiveWeekly";
import { reportRanges } from "./weeklySlides";
import type { ReportCampaign } from "./reportFunnel";

const ranges=reportRanges({from:"2026-11-23",to:"2026-11-29"});
const base:ExecutiveInput={ranges,account:"Sample account",shop:"Sample shop",currency:"THB",timezone:null,isProvisional:false,current:{},previous:{}};
function sample(from:string,n:number,gmv:number,spend:number) {
 const values={gmv,spend};
 return {current:{totals:{gmv:n*gmv,spend:n*spend},days:Array.from({length:n},(_,i)=>({
  date:new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10),values
 }))},comparison:{totals:{},days:[]},fetchedAt:"2026-12-01T00:00:00.000Z"};
}
const read=(p:ReturnType<typeof renderExecutiveWeekly>[number])=>p.elements.flatMap(e=>e.kind==="text"?[e.text]:[]);
describe("Weekly Report redesign",()=>{
 it("keeps exactly five pages and embeds a verified Creator video link",()=>{
  const pages=renderExecutiveWeekly({...base,ranking:{products:[],creatorStatus:"available",creators:[{
   id:"creator",name:"Sample Creator",grossRevenue:200,orders:2,cost:10,videoId:"123"
  }]}});
  expect(pages.map(p=>p.id)).toEqual(["wb_overview","wb_ads","wb_products","wb_live","wb_comparison"]);
  expect(read(pages[2]!)).toContain("1. Sample Creator");
  expect(pages[2]!.elements).toContainEqual(expect.objectContaining({text:"ดูคลิปยอดสูงสุด",url:"https://www.tiktok.com/player/v1/123"}));
 });
 it("inserts each Creative Breakdown beside its source and preserves the five main slides apart from numbering",()=>{
  const clip={rank:1,link:"https://www.tiktok.com/@/video/123456789",
   cover:{mime:"image/png" as const,base64:"AAAA",width:90,height:160}};
  const pages=renderExecutiveWeekly({...base,creativeCovers:{
   ads:{status:"confirmed",clips:[clip]},
   product:{status:"confirmed",clips:[{...clip,cover:null}]},
  }});
  expect(pages.map(p=>p.id)).toEqual([
   "wb_overview","wb_ads","wb_ads_creatives","wb_products","wb_product_creatives","wb_live","wb_comparison",
  ]);
  const withoutPageNumber=(page:(typeof pages)[number])=>({...page,elements:page.elements.filter(element=>
   element.kind!=="text"||!/^0\d \/ 0\d$/.test(element.text))});
  expect(pages.filter(page=>!page.id.endsWith("_creatives")).map(withoutPageNumber))
   .toEqual(renderExecutiveWeekly(base).map(withoutPageNumber));
  expect(pages[2]!.elements.filter(e=>e.kind==="picture"))
   .toEqual([expect.objectContaining({data:"image/png;base64,AAAA",url:clip.link})]);
  expect(pages[4]!.elements.filter(e=>e.kind==="picture")).toHaveLength(0);
  expect(read(pages[4]!).some(line=>line.includes("อันดับ 1 ไม่มีภาพปก"))).toBe(true);
 });
 it("shows three Product cover images and keeps a clickable link below each rank",()=>{
  const clips=[1,2,3].map(rank=>({rank,link:"https://www.tiktok.com/@/video/12345678"+rank,
   cover:{mime:"image/png" as const,base64:"AAAA",width:90,height:160}}));
  const product=(input:typeof clips|Array<(typeof clips)[number]|{rank:number;link:string;cover:null}>)=>
   renderExecutiveWeekly({...base,creativeCovers:{ads:{status:"unconfirmed",clips:[]},product:{status:"confirmed",clips:input}}})
    .find(page=>page.id==="wb_product_creatives")!;
  const full=product(clips);
  expect(full.elements.filter(e=>e.kind==="picture")).toHaveLength(3);
  for(const {rank,link} of clips){
   expect(full.elements).toContainEqual(expect.objectContaining({
    kind:"text",y:328,text:"เปิดคลิปอันดับ "+rank+" บน TikTok",url:link}));
  }
  const missing=product([clips[0]!,clips[1]!,{...clips[2]!,cover:null}]);
  expect(missing.elements.filter(e=>e.kind==="picture")).toHaveLength(2);
  expect(missing.elements).toContainEqual(expect.objectContaining({kind:"text",y:328,url:clips[2]!.link}));
 });
 it("uses objective-scoped spend and native funnel shapes, not account totals",()=>{
  const current:ReportCampaign[]=[
    {id:"1",name:"Brand Introduction",objective:"REACH",upperFunnel:true,values:{impressions:1200,spend:120}},
    {id:"2",name:"Creator Story",objective:"VIDEO_VIEWS",upperFunnel:true,values:{views6s:240,spend:24}},
    {id:"3",name:"Visit the page",objective:"TRAFFIC",upperFunnel:true,values:{clicks:60,spend:300}},
    {id:"4",name:"Shop campaign",objective:"PRODUCT_SALES",upperFunnel:false,values:{impressions:1000,spend:400}}
  ];
  const previous:ReportCampaign[]=[{...current[0]!,values:{impressions:1000,spend:100}},{...current[1]!,values:{views6s:300,spend:30}}];
  const pages=renderExecutiveWeekly({...base,adsCampaigns:{current,previous}});
  expect(pages[0]!.elements.filter(e=>e.kind==="box"&&e.funnel)).toHaveLength(3);
  expect(read(pages[0]!)).toEqual(expect.arrayContaining(["120 THB","1,200","100.00 THB","24 THB","240","0.10 THB","Product","LIVE"]));
  expect(read(pages[1]!)).toEqual(expect.arrayContaining(["Brand Introduction","Creator Story","Visit the page","Shop campaign","REACH","↑ +20%","↓ −20%","60 คลิกโฆษณา"]));
  expect(read(pages[0]!)).not.toContain("400 THB");
 });
 it("never invents an objective or a percentage when coverage is missing or the period is unfinished",()=>{
  const current=[{id:"1",name:"A",objective:"REACH",upperFunnel:true,values:{impressions:200,spend:10}}];
  const missing=read(renderExecutiveWeekly({...base,adsCampaigns:{current,previous:[{...current[0]!,values:{impressions:0}}]}})[1]!);
  expect(missing.some(s=>s.startsWith("—"))).toBe(true);
  expect(missing).toContain("เทียบไม่ได้");
  const partial=read(renderExecutiveWeekly({...base,isProvisional:true,adsCampaigns:{current,previous:[{...current[0]!,values:{impressions:100}}]}})[1]!);
  expect(partial).not.toContain("↑ +100%");
 });
 it("compares equal-length totals and ROI, and does not compute change when a day is missing",()=>{
  const seven=sample("2026-11-23",7,200,100);
  const previous=sample("2026-11-16",7,100,100);
  const six=sample("2026-11-23",6,200,100);
  const pages=renderExecutiveWeekly({...base,current:{product:seven,live:six},previous:{product:previous,live:previous}});
  expect(read(pages[4]!)).toContain("↑ +100%");
  expect(read(pages[4]!)).toContain("เทียบไม่ได้");
 });
});

describe("Custom report periods",()=>{
 it("compares a single day and crosses month or year boundaries without overlaps",()=>{
  expect(reportRanges({from:"2026-12-01",to:"2026-12-01"})).toEqual({
   current:{from:"2026-12-01",to:"2026-12-01"},comparison:{from:"2026-11-30",to:"2026-11-30"},days:1
  });
  expect(reportRanges({from:"2027-01-01",to:"2027-01-08"}).comparison).toEqual({from:"2026-12-24",to:"2026-12-31"});
  expect(reportRanges({from:"2026-10-01",to:"2026-10-31"}).comparison).toEqual({from:"2026-08-31",to:"2026-09-30"});
 });
 it("rejects impossible dates and ranges over the Performance limit",()=>{
  expect(()=>reportRanges({from:"2026-11-31",to:"2026-12-01"})).toThrow();
  expect(()=>reportRanges({from:"2026-12-01",to:"2026-11-30"})).toThrow();
  expect(()=>reportRanges({from:"2026-01-01",to:"2026-04-01"})).toThrow();
  expect(reportRanges({from:"2026-01-01",to:"2026-03-31"}).days).toBe(90);
 });
 it("keeps missing and provisional data out of percentage changes",()=>{
  const ranges=reportRanges({from:"2026-12-01",to:"2026-12-01"});
  const current={product:sample("2026-12-01",1,200,100)};
  const previous={product:sample("2026-11-30",1,100,100)};
  const pages=renderExecutiveWeekly({...base,ranges,current,previous});
  expect(read(pages[2]!)).toContain("01/12");
  expect(read(pages[4]!)).toContain("↑ +100%");
  expect(read(renderExecutiveWeekly({...base,ranges,current,previous,isProvisional:true})[4]!)).not.toContain("↑ +100%");
 });
 it("renders a 31-day report in bounded chart groups rather than just the first seven days",()=>{
  const ranges=reportRanges({from:"2026-10-01",to:"2026-10-31"});
  const current={product:sample(ranges.current.from,31,200,100)};
  const previous={product:sample(ranges.comparison.from,31,100,100)};
  const pages=renderExecutiveWeekly({...base,ranges,current,previous});
  expect(read(pages[2]!)).toContain("31/10");
  expect(read(pages[4]!)).toContain("6,200 THB");
  expect(read(pages[4]!)).toContain("3,100 THB");
 });
});
