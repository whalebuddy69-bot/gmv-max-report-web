import {describe,expect,it} from "vitest";
import JSZip from "jszip";
import {renderCreatorLivePowerPoint} from "./creatorLivePowerPointData";
import {makeWeeklyPowerPoint} from "./weeklyPowerPoint";
const values=(spend:number|null,gmv:number|null=100)=>({spend,gmv,orders:3,roi:spend?10:null});
const rows=Array.from({length:12},(_,i)=>({id:"internal-id-"+i,name:"Campaign "+i,status:"ACTIVE",values:values(i+1,i*100),settings:{accountName:"TikTok creator "+i}}));
const now={mode:"creator" as const,totals:values(78,6600),campaigns:[...rows,{id:"never",name:"Zero spend hidden",status:"ACTIVE",values:values(0)},{id:"unknown",name:"Unknown spend hidden",status:"ACTIVE",values:values(null)}],fetchedAt:"2026-12-22T05:00:00Z"};
const trend={mode:"creator" as const,days:[{date:"2026-12-01",...values(30,300),hasRows:true,cpo:10,views:20},{date:"2026-12-02",...values(48,6300),hasRows:true,cpo:16,views:70}],fetchedAt:now.fetchedAt};
const scope={account:"Example",currency:"THB",timezone:"Asia/Bangkok",shop:""};
describe("Creator LIVE report",()=>{
 it("first page graphs, page two top 3 by revenue, page three paid only, remaining paid after",async()=>{
  const {pages}=renderCreatorLivePowerPoint(now,trend,scope,{from:"2026-12-01",to:"2026-12-02"});
  expect(pages.map(p=>p.id)).toEqual(["creator_live_overview","creator_top3","creator_campaigns_0","creator_campaigns_10"]);
  const strs=pages.map(p=>p.elements.filter(e=>e.kind==="text").map(e=>e.text).join("|"));
  expect(strs[0]).toContain("Gross Revenue");expect(strs[0]).toContain("SKU Orders");expect(strs[0]).toContain("Cost per Order");
  expect(pages[0]!.elements.filter(e=>e.kind==="line")).toHaveLength(4);
  const labels=pages[0]!.elements.flatMap(e=>e.kind==="text"?[e.text]:[]);
  expect(labels.filter(x=>x==="Cost")).toHaveLength(1);expect(labels.filter(x=>x==="ROI")).toHaveLength(1);expect(labels).not.toContain("Revenue");expect(labels).not.toContain("Orders");
  expect(pages[0]!.elements.filter(e=>e.kind==="dot")).toHaveLength(8);
  expect(strs[2]).toContain("TikTok creator 11");expect(strs[2]).not.toContain("internal-id-");expect(strs[2]).not.toContain("สถานะ");expect(strs.join()).not.toContain("Zero spend hidden");expect(strs.join()).not.toContain("Unknown spend hidden");
  expect(strs[1]).toContain("Campaign 11");expect(strs[1]).toContain("Campaign 10");expect(strs[1]).toContain("Campaign 9");expect(strs[1]).not.toContain("Campaign 8");
  const ppt=makeWeeklyPowerPoint(pages,"test");const buf=await ppt.write({outputType:ppt.OutputType.arraybuffer});const zip=await JSZip.loadAsync(buf as ArrayBuffer);
  expect(await zip.file("ppt/slides/slide3.xml")?.async("string")).toContain("TikTok creator 11");
  expect(await zip.file("ppt/slides/slide2.xml")?.async("string")).toContain("Top 3");
 });
 it("reports missing trends without inventing zeros",()=>{const result=renderCreatorLivePowerPoint({...now,campaigns:[]},undefined,scope,{from:"2026-12-01",to:"2026-12-02"});expect(result.incomplete).toBe(true);expect(result.pages).toHaveLength(3);});
});
import {resolveCreatorNames,validCreatorName} from "./creatorIdentityNames";
describe("Exact identity resolution",()=>{
 it("uses only a matching verified identity or current report name; rejects zero and conflicts",()=>{
  const a={id:"a",settings:{accountName:"0",identityId:"101"}},b={id:"b",settings:{accountName:"0",identityId:"102"}};
  expect(validCreatorName("0")).toBeNull();
  expect(resolveCreatorNames("A",[a,b],{"101":{name:"Confirmed",verifiedAt:"date"}}).map(x=>x.settings.accountName)).toEqual(["Confirmed",null]);
  expect(resolveCreatorNames("B",[a],{}).map(x=>x.settings.accountName)).toEqual([null]);
  expect(resolveCreatorNames("A",[a,{id:"c",settings:{accountName:"One",identityId:"101"}},{id:"d",settings:{accountName:"Two",identityId:"101"}}],{"101":{name:"Confirmed",verifiedAt:"date"}})[0]?.settings.accountName).toBeNull();
 });
 it("does not mark a zero-cost day as missing ROI",()=>{
  const zero={...trend,days:[{...trend.days[0]!,...values(0,0),orders:0,roi:null},{...trend.days[1]!}]};
  const res=renderCreatorLivePowerPoint({...now,campaigns:rows},zero,scope,{from:"2026-12-01",to:"2026-12-02"});
  expect(res.incomplete).toBe(false);
 });
});
