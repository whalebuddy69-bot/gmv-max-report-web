import {describe,it,expect} from "vitest";
import {sourceRoi} from "./sourceRoi";
describe("source-specific ROI",()=>{
  it("uses only given source GMV and spend, including valid zero GMV",()=>{
    expect(sourceRoi({gmv:100,spend:10,adsSpend:999})).toBe(10);
    expect(sourceRoi({gmv:0,spend:10})).toBe(0);
  });
  it("never reports ROI for missing, incomplete, or zero denominator",()=>{
    expect(sourceRoi({gmv:100,spend:0})).toBeNull();
    expect(sourceRoi({gmv:null,spend:10})).toBeNull();
    expect(sourceRoi({gmv:100,spend:10},false)).toBeNull();
  });
});
