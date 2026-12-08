import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { http } from "@/api/client";
import { confirmMyushopRecovery, fetchMyushopRecoveryStatus, myushopRecoveryStatusSchema } from "@/api/myushopBudgetRecovery";
import { currentMyushopRecovery, MyushopBudgetRecovery, MyushopBudgetRecoveryDetails, myushopRecoveryKey } from "./MyushopBudgetRecovery";

const tuple = {
  recoveryId: "f1568eb3-345c-46d8-a9a4-3d3b8fa53bc3", oldOperationId: "98928755-d3b9-440f-b17b-63e4709e30dd",
  oldCampaignId: "1880000000000001", newCampaignId: "1880000000000002",
};
const available = { clientId: "myushop4", state: "AVAILABLE", ...tuple } as const;
const confirmed = { clientId: "myushop4", status: "QUARANTINED", historicalOutcome: "OUTCOME_UNKNOWN",
  recoveryId: tuple.recoveryId, oldCampaignId: tuple.oldCampaignId, newCampaignId: tuple.newCampaignId };
const now = Date.parse("2026-12-05T09:00:00.000Z");

afterEach(() => vi.restoreAllMocks());

describe("Myushop different-campaign recovery", () => {
  it("reads only the fixed scope and rejects wrong, partial, or contradictory tuples", async () => {
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: available })
      .mockResolvedValueOnce({ data: { ...available, clientId: "srihiw" } });
    const post = vi.spyOn(http, "post");
    await expect(fetchMyushopRecoveryStatus()).resolves.toEqual(available);
    await expect(fetchMyushopRecoveryStatus()).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(get).toHaveBeenCalledWith("/automation/budget/myushop4/recovery/status", { signal: undefined });
    for (const wrong of [{ ...available, oldOperationId: undefined }, { ...available, state: "UNAVAILABLE" },
      { ...available, newCampaignId: tuple.oldCampaignId }, { ...available, allowArm: true }]) {
      expect(myushopRecoveryStatusSchema.safeParse(wrong).success).toBe(false);
    }
    expect(post).not.toHaveBeenCalled();
  });

  it("posts only the explicit tuple plus acknowledgement and requires matching receipt", async () => {
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: confirmed })
      .mockResolvedValueOnce({ data: { ...confirmed, newCampaignId: "1880000000000003" } });
    await expect(confirmMyushopRecovery(tuple)).resolves.toEqual(confirmed);
    expect(post).toHaveBeenCalledWith("/automation/budget/myushop4/recover-unknown", { ...tuple, acknowledgedUnknown: true });
    await expect(confirmMyushopRecovery(tuple)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(() => confirmMyushopRecovery({ ...tuple, newCampaignId: tuple.oldCampaignId })).toThrow();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("only offers fresh actionable status or an explicit retry of the same tuple", () => {
    expect(currentMyushopRecovery(available, now - 10, now, null)).toEqual(tuple);
    expect(currentMyushopRecovery({ ...available, state: "STAGED" }, now, now, tuple)).toEqual(tuple);
    for (const [status, readAt, attempted] of [
      [available, now - 61_000, null], [available, now + 1, null],
      [available, now, { ...tuple, newCampaignId: "1880000000000003" }],
      [{ ...available, state: "QUARANTINED" }, now, tuple],
    ] as const) {
      expect(currentMyushopRecovery(status, readAt, now, attempted)).toBeNull();
    }
  });

  it("shows the unchecked acknowledgement directly when the scoped recovery panel opens", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const queries = new QueryClient();
    const post = vi.spyOn(http, "post");
    queries.setQueryData(myushopRecoveryKey(7), available, { updatedAt: now });
    const html = renderToStaticMarkup(<QueryClientProvider client={queries}><MyushopBudgetRecovery userId={7} /></QueryClientProvider>);
    expect(html).toContain("ตรวจรายการปรับงบเดิม");
    expect(html).not.toContain("<details");
    expect(html).toContain(tuple.oldCampaignId);
    expect(html).toContain(tuple.newCampaignId);
    expect(html).toContain("ไม่เปิด Auto ให้เอง");
    expect(html).toMatch(/<input[^>]*type="checkbox"[^>]*\/>/);
    expect(html).not.toMatch(/<input[^>]*\schecked=""[^>]*\/>/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>ยืนยันกู้คืนให้แคมเปญใหม่<\/button>/);
    expect(post).not.toHaveBeenCalled();
    queries.clear();
  });

  it("explains why a stale acknowledgement is disabled and offers a safe refresh", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const queries = new QueryClient();
    queries.setQueryData(myushopRecoveryKey(7), available, { updatedAt: now - 61_000 });
    const html = renderToStaticMarkup(<QueryClientProvider client={queries}><MyushopBudgetRecoveryDetails userId={7} /></QueryClientProvider>);
    expect(html).toContain("ข้อมูลตรวจสอบหมดอายุ");
    expect(html).toContain(">ตรวจสถานะการกู้คืนล่าสุด</button>");
    expect(html).toMatch(/<input[^>]*disabled=""/);
    queries.clear();
  });

  it("shows verified recovery as distinct from an Auto authorization", () => {
    const queries = new QueryClient();
    queries.setQueryData(myushopRecoveryKey(7), { ...available, state: "QUARANTINED" });
    const html = renderToStaticMarkup(<QueryClientProvider client={queries}><MyushopBudgetRecoveryDetails userId={7} /></QueryClientProvider>);
    expect(html).toContain("กู้คืนให้แคมเปญใหม่แล้ว · ยังไม่ได้เปิด Auto Budget Increase");
    expect(html).not.toContain("ยืนยันกู้คืนให้แคมเปญใหม่");
    expect(html).not.toContain("<input");
    queries.clear();
  });
});
