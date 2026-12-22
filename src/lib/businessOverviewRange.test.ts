import {describe,it,expect} from "vitest";
import {businessOverviewRange} from "./businessOverviewRange";
describe("business period in Bangkok",()=>{
 it("month to date",()=>expect(businessOverviewRange("month",new Date("2026-12-21T14:00:00Z"))).toEqual({from:"2026-12-01",to:"2026-12-21"}));
 it("three calendar months includes current",()=>expect(businessOverviewRange("threeMonths",new Date("2026-12-21T14:00:00Z"))).toEqual({from:"2026-10-01",to:"2026-12-21"}));
 it("handles new year and Bangkok midnight",()=>expect(businessOverviewRange("threeMonths",new Date("2026-12-31T17:10:00Z"))).toEqual({from:"2026-11-01",to:"2027-01-01"}));
});
