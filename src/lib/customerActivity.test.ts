import {describe,it,expect} from "vitest";import {activityStatus,bangkokToday,focusedInactiveCount,focusedAlertState,focusedAlertLabel,isCustomerActivityRange} from "./customerActivity";
describe("daily spend activity",()=>{it("positive spend is active even with partial data",()=>expect(activityStatus({spend:0.01,complete:false})).toBe("active"));it("verified zero is inactive",()=>expect(activityStatus({spend:0,complete:true})).toBe("inactive"));it("both sources returned no rows is inactive, not a numeric zero",()=>expect(activityStatus({spend:null,complete:false,reason:"noRows"})).toBe("inactive"));it("error, missing authorization or partial zero is unknown",()=>{for(const reason of ["requestError","unauthorized","missingCurrency",null])expect(activityStatus({spend:0,complete:false,reason})).toBe("unknown");});it("today follows Bangkok date",()=>expect(bangkokToday(new Date("2026-12-23T17:01:00Z"))).toBe("2026-12-24"));});

it("alerts only truly inactive focused accounts",()=>expect(focusedInactiveCount([{id:"1",spend:0,complete:true},{id:"2",spend:0,complete:true},{id:"3",spend:14,complete:true},{id:"4",spend:null,complete:false,reason:"requestError"}],["1","3","4"])).toBe(1));


describe("focused alert validity",()=>{
 const rows=[{id:"1",spend:0,complete:true},{id:"2",spend:1,complete:true},{id:"3",spend:0,complete:true}];
 it("preserves last-known count on errors, then recovers",()=>{
  expect(focusedAlertState(rows,["1"],false)).toEqual({kind:"fresh",count:1});
  const stale=focusedAlertState(rows,["1"],true);
  expect(stale).toEqual({kind:"stale",count:1});
  expect(focusedAlertLabel(stale)).toContain("รอบล่าสุด 1");
  expect(focusedAlertState([{...rows[0]!,spend:2}],["1"],false)).toEqual({kind:"fresh",count:0});
 });
 it("zero in a stale report still warns; focus changes recompute its last-known count",()=>{
  expect(focusedAlertState(rows,["2"],true)).toEqual({kind:"stale",count:0});
  expect(focusedAlertState(rows,["1","3"],true)).toEqual({kind:"stale",count:2});
  expect(focusedAlertState(rows,["3"],true)).toEqual({kind:"stale",count:1});
  expect(focusedAlertState(rows,[],true)).toEqual({kind:"stale",count:0});
 });
 it("distinguishes an unavailable report from the first loading state",()=>{
  expect(focusedAlertState(undefined,["1"],true)).toEqual({kind:"unavailable",count:null});
  expect(focusedAlertState(undefined,["1"],false)).toEqual({kind:"pending",count:null});
 });
 it("rejects mismatched report dates including previous-day cache",()=>{
  expect(isCustomerActivityRange({from:"2026-12-24",to:"2026-12-24"},"2026-12-24")).toBe(true);
  expect(isCustomerActivityRange({from:"2026-12-23",to:"2026-12-23"},"2026-12-24")).toBe(false);
  expect(isCustomerActivityRange({from:"2026-12-23",to:"2026-12-24"},"2026-12-24")).toBe(false);
 });
});
