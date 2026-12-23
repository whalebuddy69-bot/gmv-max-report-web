import {describe,it,expect} from "vitest";
import {businessOverviewRange,businessMonthComparison,monthlyChange,compareNullableAmounts,businessYearQuarters} from "./businessOverviewRange";
describe("business period in Bangkok",()=>{
 it("month to date",()=>expect(businessOverviewRange("month",new Date("2026-12-21T14:00:00Z"))).toEqual({from:"2026-12-01",to:"2026-12-21"}));
 it("three calendar months includes current",()=>expect(businessOverviewRange("threeMonths",new Date("2026-12-21T14:00:00Z"))).toEqual({from:"2026-10-01",to:"2026-12-21"}));
 it("handles new year and Bangkok midnight",()=>expect(businessOverviewRange("threeMonths",new Date("2026-12-31T17:10:00Z"))).toEqual({from:"2026-11-01",to:"2027-01-01"}));
});

describe("calendar quarter",()=>{
 it("current quarter through Bangkok today",()=>expect(businessOverviewRange("2026-Q4",new Date("2026-12-23T08:30:00Z"))).toEqual({from:"2026-10-01",to:"2026-12-23"}));
 it("historical full quarter",()=>expect(businessOverviewRange("2026-Q3",new Date("2026-12-23T08:30:00Z"))).toEqual({from:"2026-07-01",to:"2026-09-30"}));
 it("year boundary and future rejection",()=>{expect(businessOverviewRange("2027-Q1",new Date("2026-12-31T17:10:00Z"))).toEqual({from:"2027-01-01",to:"2027-01-01"});expect(()=>businessOverviewRange("2027-Q2",new Date("2026-12-31T17:10:00Z"))).toThrow();});
 it("leap year quarter",()=>expect(businessOverviewRange("2024-Q1",new Date("2026-12-23T08:30:00Z"))).toEqual({from:"2024-01-01",to:"2024-03-31"}));
});

describe("monthly comparison",()=>{
 it("matches month-to-date days",()=>expect(businessMonthComparison("2026-12-23")).toEqual({current:{from:"2026-12-01",to:"2026-12-23"},previous:{from:"2026-11-01",to:"2026-11-23"}}));
 it("compares full historical months",()=>expect(businessMonthComparison("2026-09-30").previous).toEqual({from:"2026-08-01",to:"2026-08-31"}));
 it("handles change and zero baseline",()=>{expect(monthlyChange(150,100)).toBe(50);expect(monthlyChange(75,100)).toBe(-25);expect(monthlyChange(5,0)).toBeNull();expect(monthlyChange(null,100)).toBeNull();});
});

describe("numeric table sorting",()=>{it("sorts ascending and descending with null always last",()=>{const raw=[-5,0,null,7,-22];expect([...raw].sort((a,b)=>compareNullableAmounts(a,b,"asc"))).toEqual([-22,-5,0,7,null]);expect([...raw].sort((a,b)=>compareNullableAmounts(a,b,"desc"))).toEqual([7,0,-5,-22,null]);});});

it("annual comparison uses calendar quarters and excludes future quarters",()=>{const quarters=businessYearQuarters(2026,new Date("2026-05-15T09:00:00Z"));expect(quarters.map(q=>q.range)).toEqual([{from:"2026-01-01",to:"2026-03-31"},{from:"2026-04-01",to:"2026-05-15"},null,null]);expect(businessYearQuarters(2025,new Date("2026-05-15T09:00:00Z"))[3]?.range).toEqual({from:"2025-10-01",to:"2025-12-31"});});
