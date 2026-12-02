import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { budgetReadPollInterval, scopedBudgetDisplayRead } from "./automationBudgetRead";

const data = { clientId: "ashopbytheta", overviewState: "on" };
const now = Date.parse("2026-12-03T04:30:00Z");
const error = (status: number | null, code = "HTTP_ERROR") => new ApiError("test", { code, status });
const read = (cause: unknown, dataUpdatedAt = now - 5_000, clientId = data.clientId) =>
  scopedBudgetDisplayRead({ data, dataUpdatedAt, error: cause }, clientId, now);

describe("budget read outage presentation", () => {
  it("retains only a recent exact-scope response for transient failures", () => {
    expect(read(error(429))).toMatchObject({ data, issue: { label: "เกินโควตารอบอ่าน", lastReadAt: now - 5_000 } });
    expect(read(error(503))).toMatchObject({ data, issue: { lastReadAt: now - 5_000 } });
    expect(read(error(null, "TIMEOUT"))).toMatchObject({ data, issue: { lastReadAt: now - 5_000 } });
    expect(read(error(429), now - 180_001).data).toBeUndefined();
    expect(read(error(429), now + 1).data).toBeUndefined();
    expect(read(error(429), now, "srihiw").data).toBeUndefined();
  });
  it("never retains an observed status after auth errors or an invalid response", () => {
    for (const cause of [error(401), error(403), error(404), error(null, "SCHEMA_MISMATCH")]) {
      expect(read(cause)).toMatchObject({ data: undefined, issue: { lastReadAt: null } });
    }
  });
  it("backs off after any failure even with stale would-be fast eligibility", () => {
    expect(budgetReadPollInterval(null, true)).toBe(20_000);
    expect(budgetReadPollInterval(error(429), true)).toBe(60_000);
    expect(budgetReadPollInterval(error(503), true)).toBe(60_000);
    expect(budgetReadPollInterval(error(403), true)).toBe(false);
  });
});
