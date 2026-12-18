import {describe,it,expect} from "vitest";
import {productSpendChart} from "./productSpendChart";
describe("product spend chart", () => {
  it("ranks by GMV, uses one cost/GMV scale, and distinguishes null from zero", () => {
    const entry = (id: string, grossRevenue: number, cost: number | null) => ({id,name:id,grossRevenue,cost,orders:null});
    const result=productSpendChart([entry("a",20,null),entry("b",10,123),entry("c",3,0)]);
    expect(result.rows.map(r=>[r.id,r.spend])).toEqual([["a",null],["b",123],["c",0]]);
    expect(result.scale).toBe(123);
  });
});
