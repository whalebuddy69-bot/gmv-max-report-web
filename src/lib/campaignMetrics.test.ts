import {describe,expect,it} from "vitest";
import {campaignMetricDefaults,campaignMetricOptions,readCampaignMetrics,reorderMetricColumns} from "./campaignMetrics";
describe("Ads Manager campaign metric preferences",()=>{
  it("preserves defaults and allows opt-in Revenue, Purchase and ROAS",()=>{
    expect(readCampaignMetrics(null)).toEqual([...campaignMetricDefaults]);
    expect(campaignMetricDefaults).not.toContain("revenue");
    expect(campaignMetricOptions).toEqual(expect.arrayContaining(["revenue","purchase","roas"]));
  });
  it("reorders the selected metrics only and restores that order from preferences",()=>{
    const input=["spend","purchase","revenue","roas"] as const;
    const reordered=reorderMetricColumns(input,"revenue","spend");
    expect(reordered).toEqual(["revenue","spend","purchase","roas"]);
    expect(input).toEqual(["spend","purchase","revenue","roas"]);
    expect(readCampaignMetrics(JSON.stringify(reordered))).toEqual(reordered);
    expect(reorderMetricColumns(reordered,"Campaign","roas")).toEqual(reordered);
  });
});
