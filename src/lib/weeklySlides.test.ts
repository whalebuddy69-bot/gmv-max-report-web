import { describe,expect,it } from "vitest";
import { renderWeeklyReport,weeklyRanges } from "./weeklySlides";

describe("Weekly Slides",()=>{
  it("aligns week and month by equivalent days and handles short prior months",()=>{
    const a=weeklyRanges({from:"2026-03-25",to:"2026-03-31"});
    expect(a.weekly.comparison).toEqual({from:"2026-03-18",to:"2026-03-24"});
    expect(a.monthly).toEqual({current:{from:"2026-03-01",to:"2026-03-28"},comparison:{from:"2026-02-01",to:"2026-02-28"}});
  });
  it("rejects invalid dates and nonweekly ranges",()=>{
    expect(()=>weeklyRanges({from:"2026-02-23",to:"2026-02-29"})).toThrow();
    expect(()=>weeklyRanges({from:"2026-03-22",to:"2026-03-31"})).toThrow(/7 วัน/);
  });
  it("preserves the four original pages and adds a LIVE page with missing values shown explicitly",()=>{
    const ranges=weeklyRanges({from:"2026-09-14",to:"2026-09-20"});
    const payload=renderWeeklyReport({account:"Demo advertiser",shop:"Demo shop",currency:"THB",timezone:null,isProvisional:false,ranges,week:{},month:{}});
    expect(payload.map(page=>page.id)).toEqual(["wb_weekly","wb_monthly","wb_products","wb_creatives","wb_live"]);
    expect(JSON.stringify(payload)).toContain("ไม่มีข้อมูล");
    expect(JSON.stringify(payload)).not.toContain("0 THB");
    expect(payload).toEqual(expect.arrayContaining([expect.objectContaining({id:"wb_products"}),expect.objectContaining({id:"wb_creatives"})]));
  });
  it("uses the LIVE source for weekly and month-to-date figures, keeping unavailable days blank",()=>{
    const ranges=weeklyRanges({from:"2026-03-25",to:"2026-03-31"});
    const report=(totals:Record<string,number>,day:string)=>({
      current:{totals,days:[{date:day,values:totals}]},
      comparison:{totals:{},days:[]},
      fetchedAt:"2026-04-01T00:00:00.000Z",
    });
    const payload=renderWeeklyReport({
      account:"Sample account",shop:"Sample shop",currency:"THB",timezone:null,isProvisional:false,ranges,
      week:{live:report({gmv:5000,spend:1000,orders:10},"2026-03-28"),product:report({gmv:9999},"2026-03-28")},
      month:{live:report({gmv:99000,spend:10000,orders:200},"2026-03-28")},
    });
    const page=payload.at(-1);
    const text=page?.elements.flatMap(el=>el.kind==="text"?[el.text]:[])??[];
    expect(text).toEqual(expect.arrayContaining(["5,000 THB","99,000 THB","5 เท่า","9.9 เท่า","สะสมเดือน · 31 วัน","25 · —"]));
    expect(text).not.toContain("9,999 THB");
  });
});
