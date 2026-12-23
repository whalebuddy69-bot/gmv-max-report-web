import {describe,it,expect} from "vitest";
import {bindingClippedIds,bindingRows} from "./businessBinding";
import {summarizeSelectedBusinessRows} from "./businessOverviewSelection";
const old={from:"2026-12-01",to:"2026-12-20"};
const row=(id:string,reason:string|null=null)=>({id,status:"STATUS_ENABLE",currency:"THB",spend:100,basicSpend:80,gmvSpend:20,complete:true,reason});
const dates=new Map([["1","2026-11-15T12:00:00+07:00"],["2","2026-12-10T12:00:00+07:00"],["3","2026-12-21T12:00:00+07:00"],["5","2026-12-12T12:00:00+07:00"]]);
describe("Binding spend scope",()=>{
 it("reuses exact report for pre-range; clips in-range; excludes after range, unknown and unauthorized",()=>{
 const rows=[row("1"),row("2"),row("3"),row("4"),row("5","unauthorized")];
 expect(bindingClippedIds(rows,dates,old)).toEqual(["2"]);
 const clipped={...row("2"),effectiveFrom:"2026-12-10",spend:33,basicSpend:30,gmvSpend:3};
 const actual=bindingRows(rows,dates,[clipped],old,false,false);
 expect(actual.map(a=>a.spend)).toEqual([100,33,null,null,null]);
 expect(actual.map(a=>a.reason)).toEqual([null,null,"notYetBound","bindingUnknown","unauthorized"]);
 expect(actual.map(a=>a.effectiveFrom)).toEqual(["2026-12-01","2026-12-10",null,null,"2026-12-12"]);
 const summary=summarizeSelectedBusinessRows(actual);
 expect(summary.spend).toEqual([{currency:"THB",total:133}]);expect(summary.spendChecked).toBe(2);expect(summary.active).toBe(5);
 });
 it("never uses original amount when clipped reply missing, wrong dates, loading or error",()=>{
 const wrong={...row("2"),effectiveFrom:"2026-12-02"};
 expect(bindingRows([row("2")],dates,[wrong],old,true,false)[0]).toMatchObject({reason:"bindingLoading",spend:null,complete:false});
 expect(bindingRows([row("2")],dates,[],old,false,true)[0]).toMatchObject({reason:"requestError",spend:null,complete:false});
 expect(bindingRows([row("2")],dates,[],old,false,false)[0]).toMatchObject({reason:"bindingUnavailable",spend:null});
 });
 it("preserves partial and verified zero without double counting full report",()=>{
 const partial={...row("2"),effectiveFrom:"2026-12-10",spend:0,basicSpend:0,gmvSpend:null,complete:false,reason:"requestError"};
 const result=bindingRows([row("2")],dates,[partial],old,false,false);
 expect(result[0]).toMatchObject({spend:0,complete:false,reason:"requestError"});
 expect(summarizeSelectedBusinessRows(result).spend[0]?.total).toBe(0);
 expect(summarizeSelectedBusinessRows(result).spendChecked).toBe(0);
 });
 it("includes binding day and supports exact same-day range without extra report",()=>{
 const day={from:"2026-12-10",to:"2026-12-10"};
 expect(bindingClippedIds([row("2")],dates,day)).toEqual([]);
 expect(bindingRows([row("2")],dates,[],day,false,false)[0]?.spend).toBe(100);
 });
 it("fallback includes known normal-range spend, leaves missing/partial visible, and separates currencies",()=>{
 const ordinary=row("4"),missing={...row("6"),spend:null,basicSpend:null,gmvSpend:null,complete:false,reason:"noRows"},partial={...row("7"),currency:"USD",spend:12,basicSpend:12,gmvSpend:null,complete:false,reason:"requestError"};
 const output=bindingRows([row("1"),ordinary,missing,partial,row("3")],dates,[],old,false,false,true);
 expect(output.map(a=>a.spend)).toEqual([100,100,null,12,null]);
 const fallback=output.filter(a=>a.bindingFallback);
 expect(fallback.map(a=>a.id)).toEqual(["4","6","7"]);
 expect(fallback.map(a=>a.reason)).toEqual([null,"noRows","requestError"]);
 const sub=summarizeSelectedBusinessRows(fallback);expect(sub.spend).toEqual([{currency:"THB",total:100},{currency:"USD",total:12}]);expect(sub.spendChecked).toBe(1);
 expect(summarizeSelectedBusinessRows(output).spend).toEqual([{currency:"THB",total:200},{currency:"USD",total:12}]);
 expect(output[4]?.reason).toBe("notYetBound");
 });
});
