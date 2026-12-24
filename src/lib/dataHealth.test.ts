import {describe,it,expect} from "vitest";
import {inspectHealth,healthTone} from "./dataHealth";
const range={from:"2026-12-01",to:"2026-12-24"},prior={from:"2026-11-07",to:"2026-11-30"},now=Date.parse("2026-12-24T09:00:00Z");
const advertiser="12345678",ids=["11","22","33"];
const key=["performance","report","ads",advertiser,"",range,prior,false,"shop-commerce","same-campaigns",ids];
const period=(spend:number,revenue:number,purchase:number)=>({totals:{spend,revenue,purchase,roas:revenue/spend},days:[]});
const report={current:period(23577.55,80297.45,92),comparison:period(8012.41,24147.07,24),cohortCount:3};
const campaigns=(spends:number[],idList=ids)=>idList.map((id,i)=>({id,values:{spend:spends[i]}}));
const peer=(spends:number[],idList=ids,acc=advertiser,updatedAt=now)=>({key:["performance","ads-campaigns",acc,range],data:campaigns(spends,idList),updatedAt});
describe("Data Health - passive rules",()=>{
 it("verified arithmetic without independent response is not cross-verified",()=>{
  const r=inspectHealth(key,report,null,now)!;
  expect(healthTone(r,now)).toBe("ok");expect(r.cross).toBe("not-checked");expect(r.checks).toBeGreaterThan(0);
  expect(JSON.stringify(r)).not.toContain(advertiser);
 });
 it("matches only an independent exact current campaign set",()=>{
  const r=inspectHealth(key,report,null,now,[peer([20000,3500,77.55])])!;
  expect(r.cross).toBe("matched");
  expect(inspectHealth(key,report,null,now,[peer([20000,3500,77.55],["11","22","99"])])!.cross).toBe("not-checked");
  expect(inspectHealth(key,report,null,now,[peer([20000,3500,77.55],ids,"other")])!.cross).toBe("not-checked");
  expect(inspectHealth(key,report,null,now,[peer([20000,3500,77.55],ids,advertiser,now-16_000)])!.cross).toBe("not-checked");
 });
 it("flags a disagreement without claiming provider error on separately fetched results",()=>{
  const r=inspectHealth(key,report,null,now,[peer([30000,3500,77.55])])!;
  expect(r.cross).toBe("difference");expect(healthTone(r,now)).toBe("warning");
 });
 it("fails count/ROAS arithmetic, duplicate day, date and incomplete coverage",()=>{
  const r=inspectHealth(key,{...report,cohortCount:4,current:{totals:{...report.current.totals,roas:99},days:[{date:"2026-12-01"},{date:"2026-12-01"}]}},null,now)!;
  expect(healthTone(r,now)).toBe("error");expect(r.issues.length).toBeGreaterThanOrEqual(3);
 });
 it("detects combined overview spend mismatch and keeps cohort unverifiable without exact IDs",()=>{
  const p={totals:{spend:18012.41,gmv:0,roi:0},sources:{ads:{spend:8012.41},product:{spend:0},live:{spend:0}},adsMetrics:{spend:8012.41},coverage:{ads:true,stores:1,product:1,live:1},sourceRoiComplete:{product:true,live:true},days:[]};
  const r=inspectHealth(["performance","account-summary",advertiser,range,prior,"current-campaigns"],{current:p,comparison:p,adsComparisonBasis:"current-campaigns",adsCohortCount:3},null,now,[{key,data:report,updatedAt:now}])!;
  expect(healthTone(r,now)).toBe("error");expect(r.cross).toBe("not-checked");
 });
 it("classifies proxy drop and throttle without storing raw error text, stale, and ignores unrelated keys",()=>{
  const drop=inspectHealth(key,undefined,{code:"UPSTREAM_DOWN",message:"secret token"},now)!;
  expect(healthTone(drop,now)).toBe("error");expect(JSON.stringify(drop)).not.toContain("secret token");
  expect(healthTone(inspectHealth(key,null,{status:429},now)!,now)).toBe("warning");
  expect(healthTone(inspectHealth(key,report,null,now)!,now+301_000)).toBe("warning");
  expect(inspectHealth(["auth","token"],"secret",null,now)).toBeNull();
 });
});
