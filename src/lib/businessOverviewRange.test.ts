import {describe,it,expect} from "vitest";
import {businessOverviewRange,businessMonthComparison,monthlyChange,compareNullableAmounts,businessYearQuarters,businessRangeError,customBusinessPeriod,formatBusinessDateRange} from "./businessOverviewRange";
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

describe("custom Business Overview range",()=>{
 const now=new Date("2026-12-23T16:59:59Z");
 const today="2026-12-23";
 it("uses exact inclusive endpoints, including a single day",()=>{
  for(const range of [{from:"2026-12-23",to:"2026-12-23"},{from:"2026-10-03",to:"2026-12-23"}]){
   const period=customBusinessPeriod(range,today);
   expect(period).not.toBeNull();expect(businessOverviewRange(period!,now)).toEqual(range);
  }
 });
 it("allows exactly 93 inclusive days, rejects 94",()=>{
  expect(businessRangeError({from:"2026-09-22",to:today},today)).toBeNull();
  expect(businessRangeError({from:"2026-09-21",to:today},today)).toContain("93 วัน");
 });
 it("rejects blank, invalid calendar, backwards, and future dates without swapping or clamping",()=>{
  for(const range of [{from:"",to:today},{from:"2026-02-29",to:"2026-03-01"},{from:"2026-12-20",to:"2026-12-19"},{from:today,to:"2026-12-24"}]){
   expect(customBusinessPeriod(range,today)).toBeNull();
   expect(()=>businessOverviewRange({kind:"custom",...range},now)).toThrow();
  }
 });
 it("accepts real leap dates and uses Thai midnight for the future boundary",()=>{
  expect(customBusinessPeriod({from:"2024-02-29",to:"2024-02-29"},today)).not.toBeNull();
  const next={kind:"custom",from:"2026-12-24",to:"2026-12-24"} as const;
  expect(()=>businessOverviewRange(next,now)).toThrow();
  expect(businessOverviewRange(next,new Date("2026-12-23T17:00:00Z"))).toEqual({from:next.from,to:next.to});
 });
 it("formats using Thai calendar without shifting calendar day",()=>{
  expect(formatBusinessDateRange({from:"2026-12-01",to:"2026-12-23"})).toBe("1 ธ.ค. 2569 ถึง 23 ธ.ค. 2569");
 });
});

it("rejects years below 0100 to avoid Date.UTC treating them as 1900s",()=>expect(customBusinessPeriod({from:"0099-12-01",to:"0099-12-02"},"2026-12-23")).toBeNull());
