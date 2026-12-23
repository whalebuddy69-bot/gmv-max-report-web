import {describe,it,expect} from "vitest";
import {selectedBusinessRows,reconcileBusinessSelection,toggleBusinessSelection,summarizeSelectedBusinessRows,matchesBusinessAccountStatus,canOpenBusinessPerformance,type BusinessScopeRow} from "./businessOverviewSelection";
const rows:BusinessScopeRow[]=[
 {id:"1",status:"STATUS_ENABLE",currency:"THB",spend:330,basicSpend:33,gmvSpend:297,complete:true,reason:null},
 {id:"2",status:"STATUS_DISABLE",currency:"THB",spend:0,basicSpend:0,gmvSpend:null,complete:true,reason:null},
 {id:"3",status:"STATUS_ENABLE",currency:"USD",spend:20,basicSpend:null,gmvSpend:20,complete:false,reason:"requestError"},
 {id:"4",status:null,currency:null,spend:null,basicSpend:null,gmvSpend:null,complete:false,reason:"unauthorized"},
 {id:"5",status:"STATUS_ENABLE",currency:"THB",spend:null,basicSpend:null,gmvSpend:null,complete:false,reason:"noRows"},
];
describe("Business Overview selected accounts",()=>{
 it("two chosen IDs recompute only their unique account totals and source breakdown; zero is data",()=>{
  const selected=selectedBusinessRows(rows,["1","2"]);
  const summary=summarizeSelectedBusinessRows(selected);
  expect(summary).toMatchObject({count:2,active:1,statusChecked:2,spendChecked:2,partial:0,basicRows:2,gmvRows:1,
   spend:[{currency:"THB",total:330}],basicSpend:[{currency:"THB",total:33}],gmvSpend:[{currency:"THB",total:297}]});
  expect(summary.spend[0]!.total/33).toBe(10);
  expect(summarizeSelectedBusinessRows(selectedBusinessRows(rows,["2"])).spend).toEqual([{currency:"THB",total:0}]);
 });
 it("mixed currencies stay separate and partial known amounts are not treated as complete",()=>{
  const summary=summarizeSelectedBusinessRows(selectedBusinessRows(rows,["1","3","4","5"]));
  expect(summary).toMatchObject({count:4,active:3,statusChecked:3,spendChecked:1,partial:3,basicRows:1,gmvRows:2,
   spend:[{currency:"THB",total:330},{currency:"USD",total:20}],gaps:{noRows:1,requestError:1,unauthorized:1,missingCurrency:0,directoryOnly:0,pendingApproval:0,other:0}});
 });
 it("clearing selection is never All and missing amounts do not become zero",()=>{
  expect(selectedBusinessRows(rows,[])).toEqual([]);
  expect(summarizeSelectedBusinessRows([])).toMatchObject({count:0,active:0,spend:[],basicSpend:[],gmvSpend:[]});
  expect(summarizeSelectedBusinessRows(selectedBusinessRows(rows,["4","5"])).spend).toEqual([]);
 });
 it("select all includes new accounts across range refreshes; explicit subset never expands",()=>{
  const newRows=[...rows,{...rows[0]!,id:"6"}];
  expect(selectedBusinessRows(newRows,null)).toHaveLength(6);
  expect(reconcileBusinessSelection(null,newRows)).toBeNull();
  expect(selectedBusinessRows(newRows,["1","2"])).toHaveLength(2);
  expect(reconcileBusinessSelection([],newRows)).toEqual([]);
 });
 it("removes orphan IDs only when a new directory exists, keeps same IDs with updated date amounts",()=>{
  expect(reconcileBusinessSelection(["1","2"],undefined)).toEqual(["1","2"]);
  expect(reconcileBusinessSelection(["1","2"],[rows[0]!])).toEqual(["1"]);
  const otherDate=[{...rows[0]!,spend:660,basicSpend:66,gmvSpend:594}];
  expect(summarizeSelectedBusinessRows(selectedBusinessRows(otherDate,["1"])).spend).toEqual([{currency:"THB",total:660}]);
 });
 it("toggles an account from default All then can re-add or toggle individual from cleared state",()=>{
  expect(toggleBusinessSelection(null,rows,"1")).toEqual(["2","3","4","5"]);
  expect(toggleBusinessSelection(["2","3","4","5"],rows,"1")).toEqual(["2","3","4","5","1"]);
  expect(toggleBusinessSelection([],rows,"2")).toEqual(["2"]);
  expect(toggleBusinessSelection(["2"],rows,"2")).toEqual([]);
  expect(toggleBusinessSelection(["2"],rows,"missing")).toEqual(["2"]);
 });
});

it("snapshot placeholders preserve approved/pending reasons but never count as active, complete or money",()=>{
 const snapshot:BusinessScopeRow[]=[{id:"7",status:null,currency:null,spend:null,basicSpend:null,gmvSpend:null,complete:false,reason:"directoryOnly"},{id:"8",status:null,currency:null,spend:null,basicSpend:null,gmvSpend:null,complete:false,reason:"pendingApproval"}];
 const scoped=summarizeSelectedBusinessRows([...rows.slice(0,1),...snapshot]);
 expect(scoped).toMatchObject({count:3,active:1,statusChecked:1,spendChecked:1,partial:2,spend:[{currency:"THB",total:330}],gaps:{directoryOnly:1,pendingApproval:1}});
 expect(summarizeSelectedBusinessRows(snapshot).spend).toEqual([]);
});

it("pending and unknown directory placeholders never appear as Not Active or expose report links",()=>{
 const active=rows[0]!,inactive=rows[1]!;
 const partner:BusinessScopeRow={id:"7",status:null,currency:null,spend:null,complete:false,reason:"directoryOnly"};
 const pending:BusinessScopeRow={...partner,id:"8",reason:"pendingApproval"};
 expect([active,inactive,partner,pending].filter(a=>matchesBusinessAccountStatus(a,"inactive"))).toEqual([inactive]);
 expect(matchesBusinessAccountStatus(partner,"unknown")).toBe(true);
 expect(matchesBusinessAccountStatus(pending,"pending")).toBe(true);
 expect(matchesBusinessAccountStatus(pending,"unknown")).toBe(false);
 expect(matchesBusinessAccountStatus({...partner,status:"STATUS_PENDING_CONFIRM"},"pending")).toBe(true);
 for(const reason of ["directoryOnly","pendingApproval","unauthorized"])expect(canOpenBusinessPerformance(reason)).toBe(false);
 expect(canOpenBusinessPerformance(null)).toBe(true);
});
