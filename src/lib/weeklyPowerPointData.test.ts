import { beforeEach, describe, expect, it, vi } from "vitest";
import { collectWeeklyPowerPoint } from "./weeklyPowerPointData";
import { fetchAdsCampaigns, fetchPerformanceReport, fetchCreativeCovers } from "@/api/performance";
vi.mock("@/api/performance",()=>({DEFAULT_ADS_COMPARISON_BASIS:"all-account",fetchAdsCampaigns:vi.fn(),fetchPerformanceReport:vi.fn(),fetchCreativeCovers:vi.fn(),fetchProductRankings:vi.fn()}));
vi.mock("@/api/liveDaily",()=>({getLiveDaily:vi.fn()}));
const filters={advertiserId:"123",storeId:"",current:{from:"2026-11-25",to:"2026-11-26"},comparison:{from:"2026-11-23",to:"2026-11-24"}};
const scope={account:"Fixture",shop:"",currency:"THB",timezone:"Asia/Bangkok"};
const period=(spend:number)=>({totals:{spend},days:[]});
const exact={current:period(30),comparison:period(10),cohortCount:1,fetchedAt:"2026-12-01T00:00:00Z"};
describe("Ads Manager weekly export cohort",()=>{
 beforeEach(()=>{vi.resetAllMocks();vi.mocked(fetchCreativeCovers).mockResolvedValue({ads:{status:"confirmed",clips:[]},product:{status:"unconfirmed",clips:[]}} as never);});
 it("requests exact same IDs for both periods and prints prior total without daily rows",async()=>{
  vi.mocked(fetchAdsCampaigns).mockResolvedValueOnce([{id:"11",name:"Fixture 1",objective:"TRAFFIC",upperFunnel:true,values:{spend:30}}] as never).mockResolvedValueOnce([{id:"11",name:"Fixture 1",objective:"TRAFFIC",upperFunnel:true,values:{spend:10}},{id:"99",name:"Old fixture",objective:"TRAFFIC",upperFunnel:true,values:{spend:100}}] as never);
  vi.mocked(fetchPerformanceReport).mockResolvedValue(exact);
  const result=await collectWeeklyPowerPoint(filters,scope,"ads","current-campaigns");
  expect(fetchPerformanceReport).toHaveBeenCalledTimes(1);
  expect(vi.mocked(fetchPerformanceReport).mock.calls[0]?.[6]).toEqual(["11"]);
  const comparison=result.pages.find(p=>p.id==="wb_comparison")!;
  const strings=comparison.elements.flatMap(e=>e.kind==="text"?[e.text]:[]);
  expect(strings).toContain("30 THB");expect(strings).toContain("10 THB");
  expect(strings.some(x=>x.includes("เทียบชุดแคมเปญเดียวกัน"))).toBe(true);
 });
 it("defaults to full account history and preserves prior-only campaigns",async()=>{
  const row=(id:string,spend:number)=>({id,name:"Fixture "+id,objective:"TRAFFIC",upperFunnel:true,values:{spend}});
  vi.mocked(fetchAdsCampaigns).mockResolvedValueOnce([row("11",30)]).mockResolvedValueOnce([row("11",10),row("99",100)]);
  const complete=(spend:number,from:string,to:string)=>({current:{totals:{spend},days:[{date:from,values:{spend:spend/2}},{date:to,values:{spend:spend/2}}]},comparison:period(0),fetchedAt:"2026-12-01T00:00:00Z"});
  vi.mocked(fetchPerformanceReport).mockResolvedValueOnce(complete(30,filters.current.from,filters.current.to)).mockResolvedValueOnce(complete(110,filters.comparison.from,filters.comparison.to));
  const result=await collectWeeklyPowerPoint(filters,scope,"ads");
  expect(fetchPerformanceReport).toHaveBeenCalledTimes(2);
  expect(vi.mocked(fetchPerformanceReport).mock.calls.every(call=>call[6]===undefined)).toBe(true);
  const strings=result.pages.find(p=>p.id==="wb_comparison")!.elements.flatMap(e=>e.kind==="text"?[e.text]:[]);
  expect(strings).toContain("110 THB");
  expect(strings.some(x=>x.includes("ข้อมูลย้อนหลังทั้งบัญชี"))).toBe(true);
 });
 it("fails closed if current cohort cannot be verified",async()=>{
  vi.mocked(fetchAdsCampaigns).mockRejectedValue(new Error("unavailable"));
  await expect(collectWeeklyPowerPoint(filters,scope,"ads","current-campaigns")).rejects.toThrow();
  expect(fetchPerformanceReport).not.toHaveBeenCalled();
 });
});
