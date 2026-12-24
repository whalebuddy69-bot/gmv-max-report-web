import {describe,expect,it} from "vitest";
import {salesSourceBreakdown} from "./salesSourceBreakdown";
describe("GMV source breakdown",()=>{
  it("reconciles Product + LIVE with the same summary total and shares",()=>{
    expect(salesSourceBreakdown(300,100,400,{product:true,live:true})).toMatchObject({known:true,showShares:true,shares:{product:75,live:25},total:400});
    expect(salesSourceBreakdown(300,0,300,{product:true,live:true}).shares).toEqual({product:100,live:0});
  });
  it("preserves readable totals but does not mislabel partial/unknown sources",()=>{
    expect(salesSourceBreakdown(300,null,300,{product:true,live:false})).toMatchObject({known:false,showShares:false,values:{product:300,live:null},total:300,shares:{product:null,live:null}});
    expect(salesSourceBreakdown(300,100,400,{product:false,live:true}).showShares).toBe(false);
    expect(salesSourceBreakdown(300,100,450,{product:true,live:true}).showShares).toBe(false);
  });
  it("does not draw proportions for zero or negative adjustments",()=>{
    expect(salesSourceBreakdown(0,0,0,{product:true,live:true}).showShares).toBe(false);
    expect(salesSourceBreakdown(10,-2,8,{product:true,live:true})).toMatchObject({adjusted:true,showShares:false,total:8});
  });
});
