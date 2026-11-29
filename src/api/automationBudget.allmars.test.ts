import { afterEach, describe, expect, it, vi } from "vitest";
import { http } from "./client";
import { ALLMARS77_CAP_CLIENT_ID, armBudgetAuto, armBudgetAutoContinuous, budgetAutoStatusSchema,
  budgetStatusSchema, changeBudgetCap, fetchBudgetStatus, isAdditionalBudgetCapClientId,
  isContinuousBudgetClientId, requiresVerifiedRoomSpendTrendAuto, VERIFIED_ROOM_SPEND_TREND,
  WAITING_FOR_LIVE } from "./automationBudget";

const at = "2026-11-30T00:00:00.000Z";
const clientId = ALLMARS77_CAP_CLIENT_ID;
const campaignId = "1883212866504753";
const cap = { revision: 1, campaignCapMinor: 300_000, clientDailyCapMinor: 300_000, readAt: at, locked: false };
const status = { clientId, mode: "live", cap, canPrepare: true, capEditAllowed: true };
const arm = { expectedCampaignId: campaignId, expectedBudgetMinor: 30_000, expectedPolicyRevision: 1,
  expectedLiveSessionId: null, evidenceMode: VERIFIED_ROOM_SPEND_TREND, autoDetectLive: true,
  keepAutoAcrossRooms: true, allowExhaustedRecovery: true, nativeAutoOff: true, noConcurrentChanges: true } as const;
afterEach(() => vi.restoreAllMocks());

describe("Allmars77 isolated budget controls", () => {
  it("supports manual budget, creator ceiling and continuous LIVE detection without granting a one-shot", () => {
    expect(isAdditionalBudgetCapClientId(clientId)).toBe(true);
    expect(isContinuousBudgetClientId(clientId)).toBe(true);
    expect(requiresVerifiedRoomSpendTrendAuto(clientId)).toBe(true);
    expect(budgetStatusSchema.parse(status)).toMatchObject({ clientId, cap });
    const auto = { clientId, mode: "live", strategy: "continuous", evidenceMode: VERIFIED_ROOM_SPEND_TREND,
      grant: null, continuousSession: null, blockers: [], canArm: true, preview: {
        status: WAITING_FOR_LIVE, campaignId, liveSessionId: null, waitingForLive: true,
        autoDetectLive: true, keepAutoAcrossRooms: true, allowExhaustedRecovery: true,
        currentBudgetMinor: 30_000, spendMinor: null, thresholdMinor: 24_000,
        targetBudgetMinor: null, projectedClientSpendMinor: null, policyRevision: 1, observedAt: at,
      } };
    expect(budgetAutoStatusSchema.safeParse(auto).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...auto, strategy: "one-shot" }).success).toBe(false);
  });
  it("reads only the exact scope and rejects a response belonging to another creator", async () => {
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: status })
      .mockResolvedValueOnce({ data: { ...status, clientId: "boomkan" } });
    const post = vi.spyOn(http, "post");
    await expect(fetchBudgetStatus(undefined, clientId)).resolves.toMatchObject({ clientId });
    await expect(fetchBudgetStatus(undefined, clientId)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(get.mock.calls.map(([path]) => path)).toEqual(Array(2).fill("/automation/budget/allmars77/status"));
    expect(post).not.toHaveBeenCalled();
  });
  it("routes ceiling and explicit continuous authorization to this scope only", async () => {
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { revision: 1, capMinor: 300_000 } })
      .mockResolvedValueOnce({ data: { sessionId: "87c8f717-9204-4f5c-a125-eeb1b0486a29", startedAt: at } });
    await changeBudgetCap(clientId, { expectedRevision: 0, capMinor: 300_000 });
    await armBudgetAutoContinuous(clientId, arm);
    expect(post.mock.calls.map(([path]) => path)).toEqual([
      "/automation/budget/cap/allmars77", "/automation/budget/allmars77/auto/arm",
    ]);
    expect(post.mock.calls[1]?.[1]).toEqual(arm);
  });
  it("never posts a one-shot or a continuous authorization without both operator attestations", async () => {
    const post = vi.spyOn(http, "post");
    await expect(armBudgetAuto(clientId, { ...arm, durationMinutes: 120 })).rejects.toBeDefined();
    for (const field of ["nativeAutoOff", "noConcurrentChanges"] as const) {
      await expect(armBudgetAutoContinuous(clientId, { ...arm, [field]: false } as never)).rejects.toBeDefined();
    }
    expect(post).not.toHaveBeenCalled();
  });
});
