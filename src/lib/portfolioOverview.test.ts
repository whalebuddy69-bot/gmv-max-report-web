import { describe, expect, it } from "vitest";
import { targetProgress, totalInSameCurrency } from "./portfolioOverview";
describe("Customers Overview totals", () => {
  it("retains a confirmed zero but refuses partial or mixed-currency totals", () => {
    expect(totalInSameCurrency([{ amount: 0, currency: "THB" }, { amount: 20, currency: "THB" }])).toEqual({ amount: 20, currency: "THB" });
    expect(totalInSameCurrency([{ amount: null, currency: "THB" }])).toBeNull();
    expect(totalInSameCurrency([{ amount: 10, currency: "THB" }, { amount: 20, currency: "USD" }])).toBeNull();
  });
  it("does not compare targets across currencies or divide by zero", () => {
    const cost = { amount: 50, currency: "THB" };
    expect(targetProgress(cost, { amount: 100, currency: "THB" })).toBe(50);
    expect(targetProgress(cost, { amount: 100, currency: "USD" })).toBeNull();
    expect(targetProgress(cost, { amount: 0, currency: "THB" })).toBeNull();
  });
});
