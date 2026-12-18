import {describe,expect,it} from "vitest";
import {buildSpendTrend,costPerSkuOrder} from "./tiktokSpendTrend";

describe("TikTok spend trend",()=>{
  it("aligns the selected dates, keeps sources separate, and preserves zero versus missing",()=>{
    const range={from:"2026-12-08",to:"2026-12-10"};
    const rows=buildSpendTrend(range,{
      ads:[{date:"2026-12-07",values:{spend:999}},{date:"2026-12-08",values:{spend:130}},{date:"2026-12-09",values:{spend:0}}],
      product:[{date:"2026-12-08",values:{spend:80}},{date:"2026-12-09",values:{spend:null}}],
      live:[{date:"2026-12-10",values:{spend:16}}],
    });
    expect(rows).toEqual([{date:"2026-12-08",ads:130,product:80,live:null},
      {date:"2026-12-09",ads:0,product:null,live:null},{date:"2026-12-10",ads:null,product:null,live:16}]);
  });
  it("computes CPO only when spend and positive SKU orders are known",()=>{
    expect(costPerSkuOrder(90,3)).toBe(30);
    expect(costPerSkuOrder(0,2)).toBe(0);
    expect(costPerSkuOrder(null,3)).toBeNull();
    expect(costPerSkuOrder(90,0)).toBeNull();
  });
});
