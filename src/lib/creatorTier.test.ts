import { describe, expect, it } from "vitest";
import { creatorCount, creatorTier, readCreatorProfiles } from "./creatorTier";
describe("Creator Tier profiles", () => {
  it("uses the design cutoffs and never assigns a tier for missing profile data", () => {
    expect([null,0,999,1000,9999,10000,99999,100000].map(creatorTier))
      .toEqual(["unknown","starter","starter","nano","nano","micro","micro","mid"]);
  });
  it("does not turn blank into zero, keeps actual zero, and rejects invalid input", () => {
    expect(creatorCount("")).toBeNull();
    expect(creatorCount("0")).toBe(0);
    expect(creatorCount("73,000")).toBe(73000);
    expect(() => creatorCount("3K")).toThrow();
    expect(readCreatorProfiles('{"1":{"followers":0,"medianViews":"100","fit":"high"}}')["1"])
      .toEqual({followers:0,medianViews:null,fit:"high"});
  });
});
