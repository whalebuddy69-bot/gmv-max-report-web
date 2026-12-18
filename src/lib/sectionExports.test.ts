import { expect,it } from "vitest";
import {renderExecutiveWeekly} from "./executiveWeekly";
import {reportRanges} from "./weeklySlides";
const dates=reportRanges({from:"2026-11-26",to:"2026-12-02"});
const input={account:"Test advertiser",shop:"Test store",currency:"THB",timezone:null,
  isProvisional:false,ranges:dates,current:{},previous:{},creativeCovers:null};
it("keeps the combined funnel deck and scopes every standalone section",()=>{
  expect(renderExecutiveWeekly(input)).toHaveLength(7);
  for(const [section,ids] of [
    ["ads",["wb_section_cover","wb_ads","wb_ads_creatives","wb_comparison"]],
    ["product",["wb_section_cover","wb_products","wb_product_creatives","wb_comparison"]],
    ["live",["wb_section_cover","wb_live","wb_comparison"]],
  ] as const){
    const deck=renderExecutiveWeekly({...input,section});
    expect(deck.map(page=>page.id)).toEqual(ids);
    const comparison=JSON.stringify(deck.at(-1)?.elements);
    for(const [source,label] of [["ads","Ads Manager ·"],["product","Product ·"],["live","LIVE ·"]]){
      if(source!==section)expect(comparison).not.toContain(label);
    }
  }
});
