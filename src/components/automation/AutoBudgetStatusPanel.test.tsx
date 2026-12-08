import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PILOT_BUDGET_CLIENT_ID } from "@/api/automation";
import { armBudgetAuto, armBudgetAutoContinuous, armPpanBudgetAutoContinuous, ASHOP_CAP_CLIENT_ID, BOOMKAN_CAP_CLIENT_ID, BUBPA_CAP_CLIENT_ID, budgetAutoStatusSchema, fetchBudgetAutoOverviewStatus, fetchBudgetAutoStatus, KOOLKOOL_CAP_CLIENT_ID, LIVE_WAITING_FOR_SPEND, MYUSHOP_CAP_CLIENT_ID, NNSHOP_CAP_CLIENT_ID, SRIHIW_CAP_CLIENT_ID, stopBudgetAuto, stopBudgetAutoContinuous, stopPpanBudgetAutoContinuous, VERIFIED_ROOM_SPEND_TREND, WAITING_FOR_LIVE, type BudgetAutoStatus, type BudgetCapClientId } from "@/api/automationBudget";
import { ApiError, http } from "@/api/client";
import { ALLMARS77_CAP_CLIENT_ID, enableBudgetAutoCampaignFollow, LUCKYANDRICH59_CAP_CLIENT_ID } from "@/api/automationBudget";
import { AutoBudgetControls, AutoBudgetStatusBody, AutoBudgetStatusPanel, autoCampaignFollowSession, autoFormSwitchState, buildAutoArmDraft, getAutoArmPreview, matchesAutoArmDraft, resolveAutoPanelCampaign } from "./AutoBudgetStatusPanel";
import { myushopRecoveryKey } from "./MyushopBudgetRecovery";

const observedAt = "2026-03-06T01:00:00.000Z";
const now = Date.parse(observedAt) + 2_000;
const status = {
  clientId: PILOT_BUDGET_CLIENT_ID,
  mode: "shadow",
  grant: null,
  preview: {
    status: "WOULD_INCREASE", campaignId: "sample-campaign", currentBudgetMinor: 800_000,
    spendMinor: 650_000, thresholdMinor: 640_000, targetBudgetMinor: 960_000,
    projectedClientSpendMinor: 1_000_000, policyRevision: 2, observedAt,
  },
  blockers: ["NATIVE_AUTO_UNVERIFIED", "SPEND_WATERMARK_MISSING", "LIVE_DELIVERY_UNVERIFIED"],
} satisfies BudgetAutoStatus;
const sampleNumericCampaign = "1234567890123456";
const sampleLiveSessionId = "2234567890123456";
const grantId = "5dc44ae6-cb1b-41a7-93bc-07805915653a";
const expiresAt = "2026-03-06T01:30:00.000Z";
const sessionId = "6dc44ae6-cb1b-41a7-93bc-07805915653a";
const continuous = {
  ...status,
  strategy: "continuous",
  mode: "live",
  blockers: [],
  canArm: true,
  preview: { ...status.preview, campaignId: sampleNumericCampaign, liveSessionId: sampleLiveSessionId },
  continuousSession: null,
} satisfies BudgetAutoStatus;
const spendTrend = {
  ...continuous, evidenceMode: "spend-trend", preview: { ...continuous.preview, liveSessionId: null },
} satisfies BudgetAutoStatus;

afterEach(() => vi.restoreAllMocks());

describe("Creator-wide Auto campaign follow", () => {
  const clientId = ASHOP_CAP_CLIENT_ID;
  const campaignChange = { previousCampaignId: sampleNumericCampaign, currentCampaignId: "1980000000000002" };
  const byCampaign = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND,
    preview: { ...continuous.preview, autoDetectLive: true, keepAutoAcrossRooms: true } } satisfies BudgetAutoStatus;
  const creatorWide = { ...byCampaign, preview: { ...byCampaign.preview, followCampaigns: true } } satisfies BudgetAutoStatus;
  const enabled = { ...byCampaign, canArm: false, canStop: true, preview: null, blockers: ["CAMPAIGN_CHANGED"], campaignChange,
    continuousSession: { sessionId, status: "ARMED", startedAt: observedAt, autoDetectLive: true, keepAutoAcrossRooms: true }
  } satisfies BudgetAutoStatus;

  it("adds permission only to an exact scoped draft, expires older reviews, and sends only the explicit fields", async () => {
    const preview = getAutoArmPreview(creatorWide, sampleNumericCampaign, now, true);
    expect(preview?.followCampaigns).toBe(true);
    expect(budgetAutoStatusSchema.safeParse(creatorWide).success).toBe(true);
    const old = buildAutoArmDraft(byCampaign, byCampaign.preview, 30)!;
    const fresh = buildAutoArmDraft(creatorWide, creatorWide.preview, 30)!;
    expect(fresh.input).toMatchObject({ followCampaigns: true });
    expect(old.input).not.toHaveProperty("followCampaigns");
    expect(matchesAutoArmDraft(creatorWide, creatorWide.preview, fresh)).toBe(true);
    expect(matchesAutoArmDraft(creatorWide, creatorWide.preview, old)).toBe(false);
    expect(matchesAutoArmDraft(byCampaign, byCampaign.preview, fresh)).toBe(false);
    const invalid = { ...creatorWide, preview: { ...creatorWide.preview, keepAutoAcrossRooms: undefined } };
    expect(budgetAutoStatusSchema.safeParse(invalid).success).toBe(false);
    expect(buildAutoArmDraft(invalid, invalid.preview, 30)).toBeNull();
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: { sessionId, startedAt: observedAt } });
    const body = { ...creatorWide.preview, autoDetectLive: true };
    const request = { expectedCampaignId: body.campaignId, expectedBudgetMinor: body.currentBudgetMinor, expectedPolicyRevision: body.policyRevision,
      expectedLiveSessionId: body.liveSessionId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, autoDetectLive: true, keepAutoAcrossRooms: true,
      followCampaigns: true, nativeAutoOff: true, noConcurrentChanges: true } as const;
    await expect(armBudgetAutoContinuous(clientId, { ...request, keepAutoAcrossRooms: undefined })).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, request)).resolves.toMatchObject({ sessionId });
    expect(post.mock.calls).toEqual([[ `/automation/budget/${clientId}/auto/arm`, request ]]);
  });

  it("offers a separate exact one-time upgrade to the owner without writing on render", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const post = vi.spyOn(http, "post");
    const permitted = { ...enabled, canEnableCampaignFollow: true };
    expect(budgetAutoStatusSchema.safeParse(permitted).success).toBe(true);
    expect(autoCampaignFollowSession(permitted, clientId)).toBe(sessionId);
    expect(autoCampaignFollowSession(permitted, BUBPA_CAP_CLIENT_ID)).toBeNull();
    expect(autoCampaignFollowSession({ ...permitted, canStop: false }, clientId)).toBeNull();
    expect(autoCampaignFollowSession({ ...permitted, continuousSession: { ...enabled.continuousSession, status: "SENDING" } }, clientId)).toBeNull();
    expect(budgetAutoStatusSchema.safeParse({ ...permitted, canStop: false }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...permitted, continuousSession: { ...enabled.continuousSession, followCampaigns: true } }).success).toBe(false);
    const controls = (data: BudgetAutoStatus, dataUpdatedAt: number) => renderToStaticMarkup(<AutoBudgetControls
      data={data} campaignId={null} clientId={clientId} dataUpdatedAt={dataUpdatedAt} refresh={async () => null} />);
    expect(controls(permitted, now)).toContain(">ให้ Auto ตามแคมเปญใหม่</button>");
    expect(controls(permitted, now)).not.toContain("ยืนยันให้ Auto ตามแคมเปญใหม่");
    expect(controls(permitted, now - 46_000)).toMatch(/<button[^>]*disabled=""[^>]*>ให้ Auto ตามแคมเปญใหม่<\/button>/);
    expect(controls(enabled, now)).not.toContain(">ให้ Auto ตามแคมเปญใหม่</button>");
    expect(post).not.toHaveBeenCalled();
  });

  it("uses the exact protected session endpoint and rejects malformed and unknown-scope requests", async () => {
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: { following: true } });
    await expect(enableBudgetAutoCampaignFollow("unknown" as BudgetCapClientId, sessionId)).rejects.toThrow();
    await expect(enableBudgetAutoCampaignFollow(clientId, "not-a-session")).rejects.toThrow();
    await expect(enableBudgetAutoCampaignFollow(clientId, sessionId)).resolves.toEqual({ following: true });
    await expect(enableBudgetAutoCampaignFollow(PILOT_BUDGET_CLIENT_ID, sessionId)).resolves.toEqual({ following: true });
    expect(post.mock.calls).toEqual([
      [`/automation/budget/${clientId}/auto/follow`, { sessionId, acknowledgedCampaignFollow: true }],
      ["/automation/budget/auto/follow", { sessionId, acknowledgedCampaignFollow: true }],
    ]);
  });

  it("shows grandfathered guidance only on legacy sessions, and verified movement only on followers", () => {
    const legacyStatus = renderToStaticMarkup(<AutoBudgetStatusBody data={enabled} campaignId={null} now={now} />);
    expect(legacyStatus).toContain("กดหยุด Auto ของแคมเปญเดิมก่อน");
    const follower = { ...enabled, continuousSession: { ...enabled.continuousSession, followCampaigns: true,
      campaignId: campaignChange.currentCampaignId, previousCampaignId: campaignChange.previousCampaignId, campaignMovedAt: observedAt }
    } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(follower).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...enabled, continuousSession: { ...follower.continuousSession, followCampaigns: undefined } }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...enabled, continuousSession: { ...follower.continuousSession, campaignMovedAt: undefined } }).success).toBe(false);
    const html = renderToStaticMarkup(<AutoBudgetStatusBody data={follower} campaignId={null} now={now} />);
    expect(html).toContain("ตามแคมเปญใหม่ของ Creator");
    expect(html).toContain("แคมเปญที่ Auto ติดตาม:");
    expect(html).toContain("ไม่ต้องปิดแล้วเปิด Auto ใหม่");
    expect(html).not.toContain("กดหยุด Auto ของแคมเปญเดิมก่อน");
  });

  it("shows an automatic handoff as ON, without a checkbox, stop/restart instruction, or request on render", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const post = vi.spyOn(http, "post");
    const follower = { ...enabled, blockers: ["CAMPAIGN_FOLLOW_WAITING"], overviewState: "on",
      continuousSession: { ...enabled.continuousSession, campaignId: campaignChange.previousCampaignId,
        followCampaigns: true, reason: "CAMPAIGN_FOLLOW_WAITING" }
    } satisfies BudgetAutoStatus;
    const data = budgetAutoStatusSchema.parse(follower);
    const controls = (value: BudgetAutoStatus) => renderToStaticMarkup(<AutoBudgetControls
      data={value} campaignId={campaignChange.currentCampaignId} clientId={clientId} dataUpdatedAt={now}
      refresh={async () => null} variant="campaign-form" />);
    const row = controls(data);
    expect(row).toContain("เปิดอยู่ · กำลังตามแคมเปญใหม่");
    expect(row).toMatch(/role="switch" aria-checked="true"/);
    expect(row).not.toContain("เปิดอยู่ · พัก:");
    expect(row).not.toContain(">ให้ Auto ตามแคมเปญใหม่</button>");
    const body = renderToStaticMarkup(<AutoBudgetStatusBody data={data} campaignId={null} now={now} />);
    expect(body).toContain("ไม่ต้องปิดแล้วเปิด Auto ใหม่");
    expect(body).not.toContain("พบแคมเปญใหม่ แต่ Auto ยังผูกกับแคมเปญเดิม");
    expect(body).not.toContain("เหตุผลที่ยังไม่เพิ่มงบอัตโนมัติ");
    expect(controls({ ...data, blockers: ["CAMPAIGN_CHANGED", "CAMPAIGN_FOLLOW_WAITING"] }))
      .toContain("เปิดอยู่ · กำลังตามแคมเปญใหม่");
    expect(controls({ ...data, campaignChange: undefined, blockers: [],
      continuousSession: { ...follower.continuousSession, reason: "CAMPAIGN_FOLLOW_MOVED" } }))
      .toContain("เปิดอยู่ · ตามแคมเปญใหม่แล้ว");
    expect(post).not.toHaveBeenCalled();
  });

  it.each([
    ["CAMPAIGN_FOLLOW_WAITING_OLD", "ยังยืนยันไม่ได้ว่าแคมเปญเดิมหยุดแล้ว"],
    ["CAMPAIGN_FOLLOW_POLICY_PINNED", "สิทธิ์ปรับงบยังจำกัดเฉพาะแคมเปญเดิม"],
    ["WRITE_LOCKED", "มีรายการปรับงบที่ยังต้องตรวจผล"],
    ["OUTCOME_UNKNOWN", "ยังยืนยันผลการปรับงบรอบก่อนไม่ได้"],
  ])("keeps the actual %s reason visible instead of the generic handoff", (reason, explanation) => {
    const data = budgetAutoStatusSchema.parse({
      ...enabled, blockers: ["CAMPAIGN_FOLLOW_WAITING"],
      continuousSession: { ...enabled.continuousSession, followCampaigns: true, reason },
    });
    const row = renderToStaticMarkup(<AutoBudgetControls data={data}
      campaignId={campaignChange.currentCampaignId} clientId={clientId}
      dataUpdatedAt={now} refresh={async () => null} variant="campaign-form" />);
    expect(row).toContain(`เปิดอยู่ · พัก: ${explanation}`);
    expect(row).not.toContain("เปิดอยู่ · กำลังตามแคมเปญใหม่");
  });
});

describe("account settings Auto evidence",()=>{
  const clientId=ALLMARS77_CAP_CLIENT_ID;
  const ready={...continuous,clientId,evidenceMode:VERIFIED_ROOM_SPEND_TREND,overviewState:"off",
    preview:{...continuous.preview,autoDetectLive:true,keepAutoAcrossRooms:true}} satisfies BudgetAutoStatus;
  it("resolves only opt-in missing campaign IDs from fresh numeric exact-client detailed evidence",()=>{
    expect(resolveAutoPanelCampaign(ready,clientId,null,now)).toBeNull();
    expect(resolveAutoPanelCampaign(ready,clientId,null,now,true)).toBe(sampleNumericCampaign);
    expect(resolveAutoPanelCampaign(ready,clientId,"another-parent-campaign",now,true)).toBe("another-parent-campaign");
    const invalid:(BudgetAutoStatus|null)[]=[null,{...ready,clientId:LUCKYANDRICH59_CAP_CLIENT_ID},{...ready,preview:null},
      {...ready,preview:{...ready.preview,campaignId:"not-numeric"}},
      {...ready,preview:{...ready.preview,observedAt:"2026-03-05T01:00:00.000Z"}}];
    for(const data of invalid){
      expect(resolveAutoPanelCampaign(data,clientId,null,now,true)).toBeNull();
    }
    expect(resolveAutoPanelCampaign(ready,clientId,null,now+46_000,true)).toBeNull();
    expect(resolveAutoPanelCampaign(ready,clientId,null,now-8_000,true)).toBeNull();
  });
  it("shows a persistent Auto review from a fresh detailed read with no campaign Edit, and never arms on mount",()=>{
    vi.spyOn(Date,"now").mockReturnValue(now);const post=vi.spyOn(http,"post"),queries=new QueryClient();
    queries.setQueryData(["automation","budget-auto-status",7,clientId,null],ready);
    const render=(resolveCampaignFromStatus=false)=>renderToStaticMarkup(<QueryClientProvider client={queries}>
      <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={null} resolveCampaignFromStatus={resolveCampaignFromStatus}/>
    </QueryClientProvider>);
    expect(render()).not.toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    const html=render(true);expect(html).toContain("Auto Budget Increase");
    expect(html).toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    expect(html).not.toContain("ยืนยันเปิด Auto ค้าง · ใช้เงินจริง");expect(post).not.toHaveBeenCalled();queries.clear();
  });
  it("does not fall back to a nonpersistent arm, but preserves an authorized Stop without preview",()=>{
    vi.spyOn(Date,"now").mockReturnValue(now);
    const refresh=async()=>null;
    const unpinned={...ready,preview:{...ready.preview,keepAutoAcrossRooms:undefined}};
    expect(renderToStaticMarkup(<AutoBudgetControls data={unpinned} clientId={clientId} campaignId={sampleNumericCampaign}
      dataUpdatedAt={now} refresh={refresh} requirePersistentAuto/>)).toBe("");
    const active={...ready,canArm:false,canStop:true,preview:null,overviewState:"on",
      continuousSession:{sessionId,status:"ARMED",startedAt:observedAt}} satisfies BudgetAutoStatus;
    expect(renderToStaticMarkup(<AutoBudgetControls data={active} clientId={clientId} campaignId={null}
      dataUpdatedAt={now} refresh={refresh} requirePersistentAuto/>)).toContain("หยุด Auto ต่อเนื่อง");
  });
  it.each([401,403,404,503])("retains an unavailable section and retry for settings GET failure %s",code=>{
    const queries=new QueryClient({defaultOptions:{queries:{retryOnMount:false}}}),key=["automation","budget-auto-status",7,clientId,null];
    const query=queries.getQueryCache().build(queries,{queryKey:key});
    query.setState({status:"error",error:new ApiError("unavailable",{code:"HTTP_ERROR",status:code}),fetchStatus:"idle"});
    const html=renderToStaticMarkup(<QueryClientProvider client={queries}>
      <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={null} resolveCampaignFromStatus/>
    </QueryClientProvider>);
    expect(html).toContain("Auto Budget Increase");expect(html).toContain("ยังอ่านสถานะ Auto ไม่ได้");
    expect(html).toContain("ตรวจสถานะ Auto ล่าสุด");expect(html).not.toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");queries.clear();
  });
  it.each([SRIHIW_CAP_CLIENT_ID, ASHOP_CAP_CLIENT_ID] as const)("shows a scoped %s campaign change with Stop only, never an automatic rollover", (clientId) => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const campaignChange = { previousCampaignId: "1880000000000001", currentCampaignId: "1880000000000002" };
    const switched = budgetAutoStatusSchema.parse({
      ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, blockers: ["CAMPAIGN_CHANGED"],
      canArm: false, canStop: true, preview: null, campaignChange,
      continuousSession: { sessionId, status: "ARMED", startedAt: observedAt, autoDetectLive: true, keepAutoAcrossRooms: true },
    });
    const queries = new QueryClient();
    const post = vi.spyOn(http, "post");
    queries.setQueryData(["automation", "budget-auto-status", 7, clientId, null], switched);
    const html = renderToStaticMarkup(<QueryClientProvider client={queries}>
      <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={null} resolveCampaignFromStatus />
    </QueryClientProvider>);
    expect(html).toContain("พบแคมเปญใหม่ แต่ Auto ยังผูกกับแคมเปญเดิม");
    expect(html).toContain(campaignChange.previousCampaignId);
    expect(html).toContain(campaignChange.currentCampaignId);
    expect(html).toContain(">หยุด Auto ของแคมเปญเดิม</button>");
    expect(html).not.toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    expect(post).not.toHaveBeenCalled();
    queries.clear();

    for (const invalid of [{ ...switched, canArm: true }, { ...switched, clientId: "not-configured" },
      { ...switched, blockers: [] }, { ...switched, campaignChange: { ...campaignChange, currentCampaignId: campaignChange.previousCampaignId } },
      { ...switched, campaignChange: { ...campaignChange, currentCampaignId: "not-numeric" } }]) {
      expect(budgetAutoStatusSchema.safeParse(invalid).success).toBe(false);
    }
  });
  it.each([
    [429, "มีคำขอตรวจสถานะพร้อมกันมากเกินไป", true],
    [503, "ติดต่อบริการตรวจสถานะไม่ได้ชั่วคราว", true],
    [401, "กรุณาเข้าสู่ระบบอีกครั้ง", false],
    [403, "บัญชีนี้ไม่ได้รับสิทธิ์ตรวจสถานะ", false],
    [404, "บริการสำหรับบัญชีนี้ยังไม่พร้อม", false],
  ])("keeps only a read-only latest known state on eligible HTTP %s failures", (code, message, keep) => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const queries = new QueryClient(), key = ["automation", "budget-auto-status", 7, clientId, null];
    const active = { ...ready, overviewState: "on", canArm: false, canStop: true,
      blockers: ["CONTEXT_UNAVAILABLE"], continuousSession: {
        sessionId, status: "ARMED", startedAt: observedAt, autoDetectLive: true, keepAutoAcrossRooms: true,
      } } satisfies BudgetAutoStatus;
    queries.setQueryData(key, active, { updatedAt: now - 5_000 });
    const query = queries.getQueryCache().find({ queryKey: key })!;
    query.setState({ status: "error", errorUpdatedAt: now, error: new ApiError("test", { code: "HTTP_ERROR", status: code }), fetchStatus: "idle" });
    const post = vi.spyOn(http, "post");
    for (const variant of ["panel", "campaign-form"] as const) {
      const html = renderToStaticMarkup(<QueryClientProvider client={queries}>
        <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={null} resolveCampaignFromStatus variant={variant} />
      </QueryClientProvider>);
      expect(html).toContain(message);
      expect(html.includes("อ่านอย่างเดียว (ไม่ใช่สถานะปัจจุบัน)")).toBe(keep);
      if (keep) expect(html).toContain("เปิดอยู่ · พัก: ยังอ่านข้อมูลแคมเปญหรือเพดานไม่ครบ");
      expect(html).not.toMatch(/หยุด Auto ต่อเนื่อง|ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง|role="switch"|฿8,000/);
      if (code === 429) expect(html).toMatch(/<button[^>]*disabled=""[^>]*>ตรวจสถานะ Auto ล่าสุด<\/button>/);
    }
    expect(post).not.toHaveBeenCalled();
    queries.clear();
  });
  it("displays a recent informational preview after its 45-second write review expires", () => {
    vi.spyOn(Date, "now").mockReturnValue(now + 55_000);
    const queries = new QueryClient();
    queries.setQueryData(["automation", "budget-auto-status", 7, clientId, null], ready);
    const html = renderToStaticMarkup(<QueryClientProvider client={queries}>
      <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={null} resolveCampaignFromStatus />
    </QueryClientProvider>);
    expect(html).toContain("฿8,000.00");
    expect(html).toContain("อ่านรายงาน");
    expect(html).not.toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    expect(html).toContain("ตรวจสถานะ Auto ล่าสุด");
    queries.clear();
  });
  it("offers the direct recovery acknowledgement only inside Myushop's scoped account panel", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const queries = new QueryClient();
    const recovery = { clientId: MYUSHOP_CAP_CLIENT_ID, state: "AVAILABLE", recoveryId: grantId, oldOperationId: sessionId,
      oldCampaignId: "1880000000000001", newCampaignId: sampleNumericCampaign } as const;
    queries.setQueryData(myushopRecoveryKey(7), recovery, { updatedAt: now });
    const render = (clientId: BudgetCapClientId, resolve = true) => renderToStaticMarkup(<QueryClientProvider client={queries}>
      <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={null} resolveCampaignFromStatus={resolve} />
    </QueryClientProvider>);
    const visible = render(MYUSHOP_CAP_CLIENT_ID);
    expect(visible).toContain("ตรวจรายการปรับงบเดิม");
    expect(visible).toContain("รับทราบว่าผลของคำสั่งเดิมยังไม่ยืนยัน");
    expect(visible).not.toContain("<details");
    expect(render(SRIHIW_CAP_CLIENT_ID)).not.toContain("ตรวจรายการปรับงบเดิม");
    expect(render(MYUSHOP_CAP_CLIENT_ID, false)).not.toContain("ตรวจรายการปรับงบเดิม");
    queries.clear();
  });

  it("offers a one-step recovery entry from the compact Myushop Edit panel when a budget item is unresolved", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const queries = new QueryClient();
    const render = (clientId: BudgetCapClientId) => renderToStaticMarkup(<QueryClientProvider client={queries}>
      <AutoBudgetStatusPanel clientId={clientId} userId={7} campaignId={sampleNumericCampaign} variant="campaign-form" />
    </QueryClientProvider>);
    for (const clientId of [MYUSHOP_CAP_CLIENT_ID, SRIHIW_CAP_CLIENT_ID]) {
      queries.setQueryData(["automation", "budget-auto-status", 7, clientId, sampleNumericCampaign],
        { ...continuous, evidenceMode: VERIFIED_ROOM_SPEND_TREND, clientId, canArm: false, preview: null, blockers: ["WRITE_LOCKED"] });
    }
    expect(render(MYUSHOP_CAP_CLIENT_ID)).toMatch(/<button[^>]*aria-controls="[^"]+"[^>]*>ตรวจรายการปรับงบเดิม<\/button>/);
    expect(render(MYUSHOP_CAP_CLIENT_ID)).not.toContain("ยืนยันกู้คืนให้แคมเปญใหม่");
    expect(render(SRIHIW_CAP_CLIENT_ID)).not.toContain("ตรวจรายการปรับงบเดิม");
    expect(queries.getQueryCache().find({ queryKey: myushopRecoveryKey(7) })).toBeUndefined();
    const query = queries.getQueryCache().find({ queryKey: ["automation", "budget-auto-status", 7, MYUSHOP_CAP_CLIENT_ID, sampleNumericCampaign] })!;
    query.setState({ status: "error", errorUpdatedAt: now, error: new ApiError("denied", { code: "HTTP_ERROR", status: 403 }) });
    expect(render(MYUSHOP_CAP_CLIENT_ID)).not.toContain("ตรวจรายการปรับงบเดิม");
    queries.clear();
  });
});

describe("read-only Auto budget panel", () => {
  it("labels the calculated proposal and blockers without any button or live claim", () => {
    const html = renderToStaticMarkup(<AutoBudgetStatusBody data={status} campaignId={status.preview.campaignId} now={now} />);
    expect(html).toContain("ประเมินอย่างเดียว · ไม่เพิ่มงบ");
    expect(html).toContain("฿6,400.00");
    expect(html).toContain("฿9,600.00");
    expect(html).toContain("฿10,000.00");
    expect(html).toContain("ไม่ใช่เวลาที่ TikTok อัปเดตยอดใช้");
    expect(html).toContain("ยังยืนยันไม่ได้ว่า Auto Budget ของ TikTok ปิดอยู่");
    expect(html).toContain("ยังยืนยันไม่ได้ว่ากำลังไลฟ์และแคมเปญกำลังส่งโฆษณา");
    expect(html).not.toContain("<button");
  });

  it("does not display old, future, or foreign campaign numbers", () => {
    for (const [campaignId, clock] of [["other-campaign", now], [null, now], [status.preview.campaignId, now + 181_000], [status.preview.campaignId, now - 8_000]] as const) {
      const html = renderToStaticMarkup(<AutoBudgetStatusBody data={status} campaignId={campaignId} now={clock} />);
      expect(html).toContain("ยังไม่มีผลประเมินล่าสุดของแคมเปญนี้");
      expect(html).not.toContain("฿9,600.00");
    }
  });

  it("rejects contradictory calculated amounts and doesn't leak unknown error labels", () => {
    expect(budgetAutoStatusSchema.safeParse(status).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...status, preview: { ...status.preview, targetBudgetMinor: 300 } }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...status, preview: { ...status.preview, projectedClientSpendMinor: 800_000 } }).success).toBe(false);
    const data = { ...status, mode: "disabled", preview: null, blockers: ["unknown-internal-tag"] } satisfies BudgetAutoStatus;
    const html = renderToStaticMarkup(<AutoBudgetStatusBody data={data} campaignId={null} now={now} />);
    expect(html).toContain("Auto ยังไม่เปิด");
    expect(html).toContain("มีเงื่อนไขความปลอดภัยที่ยังไม่ผ่าน");
    expect(html).not.toContain("unknown-internal-tag");
  });

  it("uses only scoped GET and rejects a response for another Creator", async () => {
    const srihiw = { ...status, clientId: SRIHIW_CAP_CLIENT_ID, mode: "disabled", preview: null };
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: status }).mockResolvedValueOnce({ data: srihiw }).mockResolvedValueOnce({ data: status });
    const post = vi.spyOn(http, "post");
    await expect(fetchBudgetAutoStatus(PILOT_BUDGET_CLIENT_ID)).resolves.toEqual(status);
    await expect(fetchBudgetAutoStatus(SRIHIW_CAP_CLIENT_ID)).resolves.toEqual(srihiw);
    await expect(fetchBudgetAutoStatus(SRIHIW_CAP_CLIENT_ID)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      "/automation/budget/auto/status", "/automation/budget/srihiw/auto/status", "/automation/budget/srihiw/auto/status",
    ]);
    expect(post).not.toHaveBeenCalled();
  });

  it("requires explicit live capability, no blockers, and the exact fresh campaign even below the threshold", () => {
    const ready = { ...status, clientId: NNSHOP_CAP_CLIENT_ID, mode: "live", canArm: true, blockers: [],
      preview: { ...status.preview, campaignId: sampleNumericCampaign, status: "BELOW_THRESHOLD", spendMinor: 200,
        targetBudgetMinor: null, projectedClientSpendMinor: null },
    } satisfies BudgetAutoStatus;
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    expect(getAutoArmPreview(ready, "1234567890123457", now)).toBeNull();
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now + 46_000)).toBeNull();
    expect(getAutoArmPreview({ ...ready, canArm: undefined }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, mode: "shadow" }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, blockers: ["SPEND_WATERMARK_MISSING"] }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, preview: { ...ready.preview, status: "CAMPAIGN_CAP_EXCEEDED" } }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, grant: { grantId, status: "ARMED", expiresAt } }, sampleNumericCampaign, now)).toBeNull();
  });

  it("renders no controls for unavailable permission, an unrelated Creator or an unauthorized stop", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const data = { ...status, mode: "live", blockers: [], preview: { ...status.preview, campaignId: sampleNumericCampaign } } satisfies BudgetAutoStatus;
    const props = { campaignId: sampleNumericCampaign, clientId: PILOT_BUDGET_CLIENT_ID, dataUpdatedAt: now, refresh: async () => null } as const;
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={data} />)).toBe("");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={{ ...data, canArm: true }} clientId={NNSHOP_CAP_CLIENT_ID} />)).toBe("");
    const visible = renderToStaticMarkup(<AutoBudgetControls {...props} data={{ ...data, canArm: true }} />);
    expect(visible).toContain("ตรวจเงื่อนไขก่อนเปิด Auto");
    expect(visible).not.toContain("ยืนยันเปิด Auto ใช้เงินจริง");
    const armed = { ...data, grant: { grantId, status: "ARMED", expiresAt } };
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={armed} />)).toBe("");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={{ ...armed, canStop: true }} />)).toContain("หยุดรอบ Auto");
  });

  it("routes the remaining one-shot commands to nnshop5719 only and parses exact bodies", async () => {
    const clientId = NNSHOP_CAP_CLIENT_ID;
    const scope = { ...status, clientId, canArm: false };
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 40_000, expectedPolicyRevision: 2,
      durationMinutes: 30, nativeAutoOff: true, noConcurrentChanges: true } as const;
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: scope });
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { grantId, expiresAt } }).mockResolvedValueOnce({ data: { stopped: true } });
    await expect(fetchBudgetAutoStatus(clientId)).resolves.toEqual(scope);
    await expect(armBudgetAuto(clientId, input)).resolves.toEqual({ grantId, expiresAt });
    await expect(stopBudgetAuto(clientId, grantId)).resolves.toEqual({ stopped: true });
    await expect(armBudgetAuto(clientId, { ...input, durationMinutes: 121 })).rejects.toThrow();
    await expect(stopBudgetAuto(clientId, "some-other-record")).rejects.toThrow();
    expect(get.mock.calls.map(([path]) => path)).toEqual([`/automation/budget/${clientId}/auto/status`]);
    expect(post.mock.calls).toEqual([
      [`/automation/budget/${clientId}/auto/arm`, input],
      [`/automation/budget/${clientId}/auto/stop`, { grantId }],
    ]);
  });
});

describe("Ppan continuous Auto", () => {
  it("keeps Auto in a single compact row by default, without hiding an authorized emergency stop", () => {
    const queryClient = new QueryClient();
    const post = vi.spyOn(http, "post");
    queryClient.setQueryData(["automation", "budget-auto-overview", 7, PILOT_BUDGET_CLIENT_ID], {
      ...spendTrend, canArm: false, canStop: true, preview: null, overviewState: "on",
      continuousSession: { sessionId, status: "ARMED", startedAt: observedAt },
    } satisfies BudgetAutoStatus);
    const html = renderToStaticMarkup(<QueryClientProvider client={queryClient}>
      <AutoBudgetStatusPanel userId={7} clientId={PILOT_BUDGET_CLIENT_ID} campaignId={null} variant="campaign-form" />
    </QueryClientProvider>);
    expect(html).toContain('data-layout="compact-auto-row"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/<button[^>]*role="switch"[^>]*aria-checked="true"[^>]*>/);
    expect(html.match(/<button[^>]*role="switch"[^>]*>/)?.[0]).not.toContain(' disabled=""');
    expect(html).not.toContain("ใช้ถึง 80%");
    expect(html).not.toContain("ยืนยันเปิด Auto ต่อเนื่อง ใช้เงินจริง");
    expect(post).not.toHaveBeenCalled();
    queryClient.clear();
  });

  it("shows the scoped Auto switch and never treats an available preview as an armed session", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const post = vi.spyOn(http, "post");
    const props = { variant: "campaign-form", campaignId: sampleNumericCampaign, clientId: PILOT_BUDGET_CLIENT_ID, dataUpdatedAt: now, refresh: async () => null } as const;
    const tag = (html: string) => html.match(/<button[^>]*role="switch"[^>]*>/)?.[0] ?? "";
    const ready = { ...continuous, evidenceMode: VERIFIED_ROOM_SPEND_TREND,
      preview: { ...continuous.preview, autoDetectLive: true, keepAutoAcrossRooms: true } } satisfies BudgetAutoStatus;
    const available = renderToStaticMarkup(<AutoBudgetControls {...props} data={ready} />);
    expect(tag(available)).toContain('aria-checked="false"');
    expect(tag(available)).not.toContain(' disabled=""');
    expect(available).not.toContain("ยืนยันเปิด Auto ต่อเนื่อง ใช้เงินจริง");
    const blocked = renderToStaticMarkup(<AutoBudgetControls {...props} data={ready} blockAutoStart />);
    expect(tag(blocked)).toContain(' disabled=""');
    const activeSummary = { ...spendTrend, canArm: false, canStop: true, preview: null, overviewState: "on",
      continuousSession: { sessionId, status: "ARMED", startedAt: observedAt },
    } satisfies BudgetAutoStatus;
    const enabled = renderToStaticMarkup(<AutoBudgetControls {...props} campaignId={null} data={activeSummary} blockAutoStart />);
    expect(tag(enabled)).toContain('aria-checked="true"');
    expect(tag(enabled)).not.toContain(' disabled=""');
    expect(autoFormSwitchState(activeSummary, SRIHIW_CAP_CLIENT_ID)).toBeNull();
    expect(autoFormSwitchState({ ...activeSummary, continuousSession: null, overviewState: null }, PILOT_BUDGET_CLIENT_ID)).toBeNull();
    expect(post).not.toHaveBeenCalled();
  });

  it("requires durable authorization for every website switch, while still parsing legacy read and stop states", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    for (const clientId of [PILOT_BUDGET_CLIENT_ID, SRIHIW_CAP_CLIENT_ID, NNSHOP_CAP_CLIENT_ID, ASHOP_CAP_CLIENT_ID,
      MYUSHOP_CAP_CLIENT_ID, BUBPA_CAP_CLIENT_ID, KOOLKOOL_CAP_CLIENT_ID, BOOMKAN_CAP_CLIENT_ID, LUCKYANDRICH59_CAP_CLIENT_ID] as const) {
      const legacy = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND,
        preview: { ...continuous.preview, autoDetectLive: true } } satisfies BudgetAutoStatus;
      const ready = { ...legacy, preview: { ...legacy.preview, keepAutoAcrossRooms: true } } satisfies BudgetAutoStatus;
      const planned = { ...ready, preview: { ...ready.preview, waitingForLive: true, status: WAITING_FOR_LIVE,
        liveSessionId: null, spendMinor: null } } satisfies BudgetAutoStatus;
      const props = { variant: "campaign-form", campaignId: sampleNumericCampaign, clientId, dataUpdatedAt: now, refresh: async () => null } as const;
      const ui = (data: BudgetAutoStatus) => renderToStaticMarkup(<AutoBudgetControls {...props} data={data} />);
      const toggle = (html: string) => html.match(/<button[^>]*role="switch"[^>]*>/)?.[0];
      expect(budgetAutoStatusSchema.safeParse(legacy).success).toBe(true);
      expect(getAutoArmPreview(legacy, sampleNumericCampaign, now)).toEqual(legacy.preview);
      expect(toggle(ui(legacy))).toContain(' disabled=""');
      expect(ui(legacy)).toContain("ยังไม่พร้อมเปิด Auto แบบคงสถานะสำหรับแคมเปญนี้");
      for (const data of [ready, planned]) {
        expect(getAutoArmPreview(data, sampleNumericCampaign, now, true)).toEqual(data.preview);
        expect(getAutoArmPreview(data, "6234567890123456", now, true)).toBeNull();
        expect(getAutoArmPreview({ ...data, blockers: ["WRITE_LOCKED"] }, sampleNumericCampaign, now, true)).toBeNull();
        expect(toggle(ui(data))).toContain('aria-checked="false"');
        expect(toggle(ui(data))).not.toContain(' disabled=""');
      }
      const legacyActive = { ...legacy, canArm: false, canStop: true, continuousSession: { sessionId, startedAt: observedAt, status: "ARMED" } } satisfies BudgetAutoStatus;
      expect(toggle(ui(legacyActive))).toContain('aria-checked="true"');
      expect(toggle(ui(legacyActive))).not.toContain(' disabled=""');
    }
    expect(getAutoArmPreview(spendTrend, sampleNumericCampaign, now, true)).toBeNull();
    expect(getAutoArmPreview({ ...spendTrend, clientId: NNSHOP_CAP_CLIENT_ID, strategy: "one-shot", evidenceMode: undefined }, sampleNumericCampaign, now, true)).toBeNull();
  });

  it("shows a verified current reason in the closed compact row without inventing one", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const props = { variant: "campaign-form", campaignId: sampleNumericCampaign, clientId: PILOT_BUDGET_CLIENT_ID,
      dataUpdatedAt: now, refresh: async () => null } as const;
    const unknown = { ...spendTrend, canArm: false, blockers: ["unknown-internal-tag"],
      preview: { ...spendTrend.preview, status: "BELOW_THRESHOLD" } };
    const render = (data: BudgetAutoStatus) => renderToStaticMarkup(<AutoBudgetControls {...props} data={data} />);
    expect(render(unknown)).toContain("ยังยืนยันสถานะไม่ได้");
    expect(render(unknown)).not.toContain("ยอดใช้");
    expect(render(unknown)).not.toContain("unknown-internal-tag");
    const explicit = { ...unknown, blockers: ["unknown-internal-tag", "SCHEDULED_TARGET_NOT_EXACT", "LINE_NOT_READY"] };
    const html = render(explicit);
    expect(html).toContain("ยังเปิด Auto ไม่ได้ · งบปัจจุบันคำนวณยอดเพิ่ม 20% ไม่ลงตัวในหน่วยสตางค์");
    expect(html).not.toContain("ยังไม่พร้อมส่งแจ้งเตือน");
    expect(html).not.toContain('role="switch"');
    const stop = { ...explicit, continuousSession: { sessionId, status: "STOPPED", reason: "CAP_CHANGED", startedAt: observedAt } } satisfies BudgetAutoStatus;
    expect(render(stop)).toContain("ปิด · งบปัจจุบันคำนวณยอดเพิ่ม 20% ไม่ลงตัวในหน่วยสตางค์");
    expect(render(stop).match(/<button[^>]*role="switch"[^>]*>/)?.[0]).toContain(' disabled=""');
    const detailed = renderToStaticMarkup(<AutoBudgetStatusBody data={stop} campaignId={sampleNumericCampaign} now={now} />);
    expect(detailed).toContain("รอบ Auto ก่อนหน้า: หยุดแล้ว");
    expect(detailed).not.toContain("เพดานงบเปลี่ยนจากที่ยืนยันไว้");
    const estimate = { ...unknown, blockers: [], preview: { ...unknown.preview, status: "CAMPAIGN_CAP_EXCEEDED" } };
    expect(render(estimate)).toContain("ยังเปิด Auto ไม่ได้ · งบตามสูตรจะเกินเพดานแคมเปญ");
    expect(render({ ...estimate, preview: { ...estimate.preview, campaignId: "3234567890123456" } })).not.toContain("งบตามสูตรจะเกินเพดานแคมเปญ");
  });

  it("offers a read-only refresh for stale or failed data and keeps the arm switch unavailable", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now + 46_000);
    const props = { variant: "campaign-form", campaignId: sampleNumericCampaign, clientId: PILOT_BUDGET_CLIENT_ID } as const;
    const stale = renderToStaticMarkup(<AutoBudgetControls {...props} data={spendTrend} dataUpdatedAt={now} refresh={async () => null} />);
    expect(stale).toContain("ข้อมูล Auto หมดอายุหรือเวลาไม่ตรง");
    expect(stale).toContain("ตรวจสถานะ Auto ล่าสุด");
    expect(stale.match(/<button[^>]*role="switch"[^>]*>/)?.[0]).toContain(' disabled=""');
    const queryClient = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
    await expect(queryClient.fetchQuery({ queryKey: ["automation", "budget-auto-status", 7, PILOT_BUDGET_CLIENT_ID, sampleNumericCampaign],
      retry: false, queryFn: async () => { throw new ApiError("could not read", { code: "SERVICE_UNREACHABLE" }); } })).rejects.toThrow();
    const failed = renderToStaticMarkup(<QueryClientProvider client={queryClient}>
      <AutoBudgetStatusPanel {...props} userId={7} />
    </QueryClientProvider>);
    expect(failed).toContain("ยังอ่านสถานะ Auto ไม่ได้");
    expect(failed).toContain("ตรวจสถานะ Auto ล่าสุด");
    expect(failed).not.toContain('role="switch"');
    queryClient.clear();
  });

  it("accepts exact Ppan status and preserves nnshop5719's one-shot payload", () => {
    const session = { sessionId, status: "ARMED", startedAt: observedAt, reason: null } as const;
    expect(budgetAutoStatusSchema.safeParse({ ...continuous, continuousSession: session }).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...continuous, clientId: NNSHOP_CAP_CLIENT_ID }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...status, continuousSession: session }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...continuous, continuousSession: { ...session, sessionId: "invalid" } }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...continuous, preview: { ...continuous.preview, liveSessionId: "invalid" } }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...status, clientId: NNSHOP_CAP_CLIENT_ID }).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...status, clientId: NNSHOP_CAP_CLIENT_ID, strategy: "one-shot", mode: "disabled", preview: null }).success).toBe(true);
  });

  it("shows no-duration continuous review only when Ppan is explicitly permitted, with safety copy", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const props = { campaignId: sampleNumericCampaign, clientId: PILOT_BUDGET_CLIENT_ID, dataUpdatedAt: now, refresh: async () => null } as const;
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={{ ...continuous, canArm: false }} />)).toBe("");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={continuous} campaignId={null} />)).toBe("");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={{ ...continuous, preview: { ...continuous.preview, liveSessionId: null } }} />)).toBe("");
    const ui = renderToStaticMarkup(<AutoBudgetControls {...props} data={continuous} />);
    expect(ui).toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    expect(ui).not.toContain("10–120 นาที");
    expect(ui).not.toContain("ยืนยันเปิด Auto ต่อเนื่อง ใช้เงินจริง");
    const body = renderToStaticMarkup(<AutoBudgetStatusBody data={continuous} campaignId={sampleNumericCampaign} now={now} />);
    expect(body).toContain("ไม่จำกัดจำนวนครั้ง แต่ไม่เกินเพดานงบ");
    expect(body).toContain("หยุดเมื่อไม่พบแคมเปญที่เปิด Auto ไว้ หรือ LIVE จบหรือเปลี่ยนห้อง");
    const extra = { ...status, clientId: NNSHOP_CAP_CLIENT_ID, mode: "live", canArm: true, blockers: [], preview: continuous.preview } satisfies BudgetAutoStatus;
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={extra} clientId={NNSHOP_CAP_CLIENT_ID} />)).toContain("10–120 นาที");
  });

  it("shows an authorized emergency stop even if no campaign is observed, without offering to arm again", () => {
    const data = { ...continuous, canStop: true, continuousSession: { sessionId, startedAt: observedAt, status: "BLOCKED", reason: "CAMPAIGN_NOT_OBSERVED" } } satisfies BudgetAutoStatus;
    const props = { campaignId: null, clientId: PILOT_BUDGET_CLIENT_ID, dataUpdatedAt: now, refresh: async () => null } as const;
    const ui = renderToStaticMarkup(<AutoBudgetControls {...props} data={data} />);
    expect(ui).toContain("หยุด Auto ต่อเนื่อง");
    expect(ui).not.toContain("ตรวจเงื่อนไขก่อนเปิด Auto");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={{ ...data, canStop: false }} />)).toBe("");
    const body = renderToStaticMarkup(<AutoBudgetStatusBody data={data} campaignId={null} now={now} />);
    expect(body).toContain("ไม่พบแคมเปญที่เปิด Auto ไว้");
    expect(body).not.toContain("สิ้นสุดตามกำหนด");
  });

  it("uses fixed Ppan endpoints with no duration and stops by sessionId only", async () => {
    const input = { expectedCampaignId: sampleNumericCampaign, expectedLiveSessionId: sampleLiveSessionId, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      nativeAutoOff: true, noConcurrentChanges: true } as const;
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } })
      .mockResolvedValueOnce({ data: { stopped: true } });
    await expect(armPpanBudgetAutoContinuous(input)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(stopPpanBudgetAutoContinuous(sessionId)).resolves.toEqual({ stopped: true });
    const withDuration = { ...input, durationMinutes: 30 };
    await expect(armPpanBudgetAutoContinuous(withDuration)).rejects.toThrow();
    await expect(armPpanBudgetAutoContinuous({ ...input, expectedLiveSessionId: "not-a-room" })).rejects.toThrow();
    await expect(stopPpanBudgetAutoContinuous("not-a-session")).rejects.toThrow();
    expect(post.mock.calls).toEqual([
      ["/automation/budget/auto/arm", input], ["/automation/budget/auto/stop", { sessionId }],
    ]);
  });

  it("uses a live spend-trend review only for the exact Ppan campaign and explains the proxy", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const props = { campaignId: sampleNumericCampaign, clientId: PILOT_BUDGET_CLIENT_ID, dataUpdatedAt: now, refresh: async () => null } as const;
    expect(budgetAutoStatusSchema.safeParse(spendTrend).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...spendTrend, clientId: NNSHOP_CAP_CLIENT_ID, strategy: "one-shot" }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...spendTrend, strategy: "one-shot" }).success).toBe(false);
    expect(getAutoArmPreview(spendTrend, sampleNumericCampaign, now)).toEqual(spendTrend.preview);
    expect(getAutoArmPreview({ ...spendTrend, evidenceMode: undefined }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview(spendTrend, null, now)).toBeNull();
    expect(getAutoArmPreview({ ...spendTrend, blockers: ["NATIVE_AUTO_CONFLICT"] }, sampleNumericCampaign, now)).toBeNull();
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={spendTrend} />)).toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    const waiting = { ...spendTrend, canArm: false, canStop: true, blockers: ["SPEND_TREND_PENDING"],
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED", reason: null } } satisfies BudgetAutoStatus;
    const html = renderToStaticMarkup(<AutoBudgetStatusBody data={waiting} campaignId={sampleNumericCampaign} now={now} />);
    expect(html).toContain("เทียบยอดใช้จาก TikTok ทุก 1 นาที");
    expect(html).toContain("สัญญาณแทนการยืนยัน LIVE");
    expect(html).toContain("รอให้ยอดใช้เพิ่มขึ้นจากรอบก่อนก่อนส่งคำสั่ง");
    expect(html).not.toContain("LIVE จบหรือเปลี่ยนห้อง");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={waiting} />)).toContain("หยุด Auto ต่อเนื่อง");
  });

  it("sends only the exact Ppan spend-trend authorization without invented confirmations", async () => {
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000,
      expectedPolicyRevision: 2, evidenceMode: "spend-trend" } as const;
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } });
    await expect(armPpanBudgetAutoContinuous(input)).resolves.toEqual({ sessionId, startedAt: observedAt });
    const withRoom = { ...input, expectedLiveSessionId: sampleLiveSessionId };
    const withAttestation = { ...input, nativeAutoOff: true, noConcurrentChanges: true };
    await expect(armPpanBudgetAutoContinuous(withRoom)).rejects.toThrow();
    await expect(armPpanBudgetAutoContinuous(withAttestation)).rejects.toThrow();
    expect(post.mock.calls).toEqual([["/automation/budget/auto/arm", input]]);
  });

  it("accepts Srihiw spend-trend only and never routes its continuous commands through Ppan", async () => {
    const scoped = { ...spendTrend, clientId: SRIHIW_CAP_CLIENT_ID } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(scoped).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...scoped, evidenceMode: undefined }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...scoped, clientId: ASHOP_CAP_CLIENT_ID }).success).toBe(false);
    expect(getAutoArmPreview(scoped, sampleNumericCampaign, now)).toEqual(scoped.preview);
    expect(getAutoArmPreview({ ...scoped, evidenceMode: undefined }, sampleNumericCampaign, now)).toBeNull();
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } })
      .mockResolvedValueOnce({ data: { stopped: true } });
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2, evidenceMode: "spend-trend" } as const;
    await expect(armBudgetAutoContinuous(SRIHIW_CAP_CLIENT_ID, input)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(stopBudgetAutoContinuous(SRIHIW_CAP_CLIENT_ID, sessionId)).resolves.toEqual({ stopped: true });
    await expect(armBudgetAutoContinuous(SRIHIW_CAP_CLIENT_ID, { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000,
      expectedPolicyRevision: 2, expectedLiveSessionId: sampleLiveSessionId, nativeAutoOff: true, noConcurrentChanges: true })).rejects.toThrow();
    await expect(stopBudgetAutoContinuous("unknown-creator" as BudgetCapClientId, sessionId)).rejects.toThrow();
    expect(post.mock.calls).toEqual([["/automation/budget/srihiw/auto/arm", input], ["/automation/budget/srihiw/auto/stop", { sessionId }]]);
  });

  it.each([BOOMKAN_CAP_CLIENT_ID, LUCKYANDRICH59_CAP_CLIENT_ID] as const)("reads %s summary and readiness only from its own routes, without opting into Auto", async clientId => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const off = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND,
      overviewState: "off", canArm: false, preview: null } satisfies BudgetAutoStatus;
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: off }).mockResolvedValueOnce({ data: off })
      .mockResolvedValueOnce({ data: { ...off, clientId: KOOLKOOL_CAP_CLIENT_ID } })
      .mockResolvedValueOnce({ data: { ...off, clientId: PILOT_BUDGET_CLIENT_ID } });
    const post = vi.spyOn(http, "post");
    const { signal } = new AbortController();
    await expect(fetchBudgetAutoOverviewStatus(clientId, signal)).resolves.toEqual(off);
    await expect(fetchBudgetAutoStatus(clientId, signal)).resolves.toEqual(off);
    await expect(fetchBudgetAutoOverviewStatus(clientId, signal)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    await expect(fetchBudgetAutoStatus(clientId, signal)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(get.mock.calls).toEqual([
      [`/automation/budget/${clientId}/auto/status`, { signal, params: { view: "summary" } }],
      [`/automation/budget/${clientId}/auto/status`, { signal, params: { view: "detect-live" } }],
      [`/automation/budget/${clientId}/auto/status`, { signal, params: { view: "summary" } }],
      [`/automation/budget/${clientId}/auto/status`, { signal, params: { view: "detect-live" } }],
    ]);
    const html = renderToStaticMarkup(<AutoBudgetControls data={off} clientId={clientId}
      campaignId={sampleNumericCampaign} dataUpdatedAt={now} refresh={async () => null} variant="campaign-form" />);
    expect(html.match(/<button[^>]*role="switch"[^>]*>/)?.[0]).toContain('aria-checked="false"');
    expect(html.match(/<button[^>]*role="switch"[^>]*>/)?.[0]).toContain(' disabled=""');
    expect(html).not.toContain("ยืนยันเปิด Auto ค้าง · ใช้เงินจริง");
    expect(post).not.toHaveBeenCalled();
  });

  it.each([ASHOP_CAP_CLIENT_ID, MYUSHOP_CAP_CLIENT_ID, BUBPA_CAP_CLIENT_ID, KOOLKOOL_CAP_CLIENT_ID, BOOMKAN_CAP_CLIENT_ID, LUCKYANDRICH59_CAP_CLIENT_ID, NNSHOP_CAP_CLIENT_ID] as const)("uses immediate verified-room spend-trend Auto on the exact %s route", async (clientId) => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const ready = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND } satisfies BudgetAutoStatus;
    const armed = { ...ready, canArm: false, canStop: true,
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED" } } satisfies BudgetAutoStatus;
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: ready }).mockResolvedValueOnce({ data: continuous });
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } })
      .mockResolvedValueOnce({ data: { stopped: true } });
    const path = `/automation/budget/${clientId}/auto`;
    await expect(fetchBudgetAutoStatus(clientId)).resolves.toEqual(ready);
    await expect(fetchBudgetAutoStatus(clientId)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(get.mock.calls.map(([requestPath]) => requestPath)).toEqual([`${path}/status`, `${path}/status`]);
    expect(budgetAutoStatusSchema.safeParse(ready).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse(armed).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, evidenceMode: undefined }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, evidenceMode: "verified-room" }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...spendTrend, clientId }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, strategy: "one-shot" }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, grant: { grantId, status: "ARMED", expiresAt } }).success).toBe(false);
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    expect(getAutoArmPreview({ ...ready, evidenceMode: undefined }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, preview: { ...ready.preview, liveSessionId: null } }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, strategy: "one-shot" }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...spendTrend, clientId }, sampleNumericCampaign, now)).toBeNull();
    const props = { clientId, dataUpdatedAt: now, refresh: async () => null } as const;
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={ready} campaignId={sampleNumericCampaign} />)).toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={armed} campaignId={null} />)).toContain("หยุด Auto ต่อเนื่อง");
    const html = renderToStaticMarkup(<AutoBudgetStatusBody data={ready} campaignId={sampleNumericCampaign} now={now} />);
    expect(html).toContain("เป็นห้อง LIVE เดิม");
    expect(html).toContain("ยอดใช้จาก TikTok เพิ่มขึ้นระหว่างการอ่านสองรอบ");
    expect(html).toContain("ไม่ใช่เวลาที่ TikTok อัปเดตยอดใช้");
    expect(html).not.toContain("สัญญาณแทนการยืนยัน LIVE");
    const exact = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2 };
    const attestations = { nativeAutoOff: true, noConcurrentChanges: true } as const;
    const verifiedRoom = { ...exact, ...attestations, expectedLiveSessionId: sampleLiveSessionId };
    const input = { ...verifiedRoom, evidenceMode: VERIFIED_ROOM_SPEND_TREND } as const;
    await expect(armBudgetAutoContinuous(clientId, { ...exact, evidenceMode: "spend-trend" })).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, verifiedRoom)).rejects.toThrow();
    if (clientId !== NNSHOP_CAP_CLIENT_ID) await expect(armBudgetAuto(clientId, { ...exact, ...attestations, durationMinutes: 30 })).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, input)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(stopBudgetAutoContinuous(clientId, sessionId)).resolves.toEqual({ stopped: true });
    expect(post.mock.calls).toEqual([[`${path}/arm`, input], [`${path}/stop`, { sessionId }]]);
  });

  it.each([PILOT_BUDGET_CLIENT_ID, SRIHIW_CAP_CLIENT_ID] as const)("accepts explicit immediate hybrid status for %s without replacing the legacy flow", async (clientId) => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const ready = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(ready).success).toBe(true);
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    const armed = { ...ready, canArm: false, canStop: true, preview: null,
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED", waitingForLive: false } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(armed).success).toBe(true);
    expect(renderToStaticMarkup(<AutoBudgetControls clientId={clientId} data={armed} campaignId={null} dataUpdatedAt={now}
      refresh={async () => null} />)).toContain("หยุด Auto ต่อเนื่อง");
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } })
      .mockResolvedValueOnce({ data: { stopped: true } });
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      expectedLiveSessionId: sampleLiveSessionId, nativeAutoOff: true, noConcurrentChanges: true, evidenceMode: VERIFIED_ROOM_SPEND_TREND } as const;
    await expect(armBudgetAutoContinuous(clientId, input)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(stopBudgetAutoContinuous(clientId, sessionId)).resolves.toEqual({ stopped: true });
    const scope = clientId === PILOT_BUDGET_CLIENT_ID ? "/automation/budget" : `/automation/budget/${clientId}`;
    expect(post.mock.calls).toEqual([[`${scope}/auto/arm`, input], [`${scope}/auto/stop`, { sessionId }]]);
  });

  it.each([PILOT_BUDGET_CLIENT_ID, SRIHIW_CAP_CLIENT_ID, NNSHOP_CAP_CLIENT_ID, ASHOP_CAP_CLIENT_ID, MYUSHOP_CAP_CLIENT_ID, BUBPA_CAP_CLIENT_ID, KOOLKOOL_CAP_CLIENT_ID, BOOMKAN_CAP_CLIENT_ID, LUCKYANDRICH59_CAP_CLIENT_ID] as const)("pre-arms only an explicitly eligible exact campaign while %s waits for LIVE", async (clientId) => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const evidenceMode = clientId === PILOT_BUDGET_CLIENT_ID || clientId === SRIHIW_CAP_CLIENT_ID ? "spend-trend" : VERIFIED_ROOM_SPEND_TREND;
    const ready = { ...continuous, clientId, evidenceMode,
      preview: { ...continuous.preview, liveSessionId: null, waitingForLive: true, status: "WAITING_FOR_LIVE", spendMinor: null } } satisfies BudgetAutoStatus;
    const waiting = { ...ready, evidenceMode: VERIFIED_ROOM_SPEND_TREND, overviewState: "on", canArm: false, canStop: true, preview: null,
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED", waitingForLive: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(ready).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse(waiting).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...waiting, continuousSession: { ...waiting.continuousSession, waitingForLive: false } }).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...waiting, evidenceMode: "spend-trend" }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, preview: { ...ready.preview, liveSessionId: sampleLiveSessionId } }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, preview: { ...ready.preview, spendMinor: 0 } }).success).toBe(false);
    expect(budgetAutoStatusSchema.safeParse({ ...ready, preview: { ...ready.preview, status: "BELOW_THRESHOLD" } }).success).toBe(false);
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    expect(getAutoArmPreview(ready, null, now)).toBeNull();
    expect(getAutoArmPreview(ready, "2234567890123456", now)).toBeNull();
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now + 46_000)).toBeNull();
    expect(getAutoArmPreview({ ...ready, blockers: ["LINE_NOT_READY"] }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, clientId: "unknown-creator" as BudgetCapClientId }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, preview: { ...ready.preview, spendMinor: 0 } }, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview({ ...ready, preview: { ...ready.preview, waitingForLive: undefined } }, sampleNumericCampaign, now)).toBeNull();
    const props = { clientId, dataUpdatedAt: now, refresh: async () => null } as const;
    const review = renderToStaticMarkup(<AutoBudgetControls {...props} data={ready} campaignId={sampleNumericCampaign} />);
    expect(review).toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");
    const details = renderToStaticMarkup(<AutoBudgetStatusBody data={ready} campaignId={sampleNumericCampaign} now={now} />);
    expect(details).toContain("เปิดรอได้โดยยังไม่เพิ่มงบ");
    expect(details).not.toContain("สัญญาณแทนการยืนยัน LIVE");
    const armed = renderToStaticMarkup(<AutoBudgetControls {...props} data={waiting} campaignId={null} variant="campaign-form" />);
    expect(armed).toContain("เปิดแล้ว · รอ LIVE");
    expect(armed).toContain('aria-checked="true"');
    expect(armed).not.toContain("ยังไม่ยืนยันแคมเปญ");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={waiting} campaignId={null} />)).toContain("หยุด Auto ต่อเนื่อง");
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } })
      .mockResolvedValueOnce({ data: { stopped: true } });
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      expectedLiveSessionId: null, nativeAutoOff: true, noConcurrentChanges: true, evidenceMode: VERIFIED_ROOM_SPEND_TREND } as const;
    await expect(armBudgetAutoContinuous("unknown-creator" as BudgetCapClientId, input)).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, { ...input, noConcurrentChanges: false } as unknown as typeof input)).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, input)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(stopBudgetAutoContinuous(clientId, sessionId)).resolves.toEqual({ stopped: true });
    const scope = clientId === PILOT_BUDGET_CLIENT_ID ? "/automation/budget" : `/automation/budget/${clientId}`;
    expect(post.mock.calls).toEqual([[`${scope}/auto/arm`, input], [`${scope}/auto/stop`, { sessionId }]]);
  });

  it("keeps old wait-next authority separate from a new opt-in to check for a verified LIVE each minute", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const clientId = BUBPA_CAP_CLIENT_ID;
    const old = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND,
      preview: { ...continuous.preview, status: WAITING_FOR_LIVE, waitingForLive: true, spendMinor: null, liveSessionId: null } } satisfies BudgetAutoStatus;
    const next = { ...old, preview: { ...old.preview, autoDetectLive: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(old).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse(next).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...next, preview: { ...next.preview, spendMinor: 800 } }).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...next, clientId: PILOT_BUDGET_CLIENT_ID, evidenceMode: "spend-trend" }).success).toBe(true);
    expect(getAutoArmPreview(next, sampleNumericCampaign, now)).toEqual(next.preview);
    const common = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      expectedLiveSessionId: null, evidenceMode: VERIFIED_ROOM_SPEND_TREND } as const;
    expect(buildAutoArmDraft(old, old.preview, 30)?.input).toEqual(common);
    expect(buildAutoArmDraft(next, next.preview, 30)?.input).toEqual({ ...common, autoDetectLive: true });
    const waiting = { ...old, canArm: false, canStop: true, preview: null,
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED", waitingForLive: true } } satisfies BudgetAutoStatus;
    const detecting = { ...waiting, continuousSession: { ...waiting.continuousSession, autoDetectLive: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse({ ...detecting, clientId: PILOT_BUDGET_CLIENT_ID, evidenceMode: "spend-trend",
      continuousSession: { ...detecting.continuousSession, status: "STOPPED", waitingForLive: false } }).success).toBe(true);
    const props = { clientId, campaignId: null, dataUpdatedAt: now, refresh: async () => null } as const;
    expect(getAutoArmPreview(waiting, sampleNumericCampaign, now)).toBeNull();
    const legacyHtml = renderToStaticMarkup(<AutoBudgetStatusBody data={waiting} campaignId={null} now={now} />);
    expect(legacyHtml).toContain("รอบเดิมรอ LIVE ใหม่เท่านั้น");
    expect(legacyHtml).toContain("หยุด Auto แล้วเปิดใหม่");
    expect(legacyHtml).not.toContain("กำลังตรวจหาห้อง LIVE");
    expect(renderToStaticMarkup(<AutoBudgetStatusBody data={{ ...waiting, preview: next.preview }}
      campaignId={sampleNumericCampaign} now={now} />)).not.toContain("ตรวจทุก 1 นาที");
    expect(renderToStaticMarkup(<AutoBudgetControls {...props} data={detecting} variant="campaign-form" />)).toContain("เปิดแล้ว · กำลังตรวจหาห้อง LIVE");
    const newHtml = renderToStaticMarkup(<AutoBudgetStatusBody data={next} campaignId={sampleNumericCampaign} now={now} />);
    expect(newHtml).toContain("ตรวจทุก 1 นาที");
    expect(newHtml).toContain("ไม่ย้ายไปห้องถัดไป");
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: { sessionId, startedAt: observedAt } });
    const oldInput = { ...common, nativeAutoOff: true, noConcurrentChanges: true } as const;
    const newInput = { ...oldInput, autoDetectLive: true } as const;
    await expect(armBudgetAutoContinuous(clientId, oldInput)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(armBudgetAutoContinuous(clientId, newInput)).resolves.toEqual({ sessionId, startedAt: observedAt });
    expect(post.mock.calls).toEqual([[`/automation/budget/${clientId}/auto/arm`, oldInput], [`/automation/budget/${clientId}/auto/arm`, newInput]]);
  });

  it("can authorize the exact current LIVE with no spend while displaying only its verified Bangkok start", async () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const clientId = ASHOP_CAP_CLIENT_ID, liveSessionStartedAt = "2026-03-06T00:17:00.000Z";
    const ready = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND,
      preview: { ...continuous.preview, status: LIVE_WAITING_FOR_SPEND, autoDetectLive: true, spendMinor: null,
        targetBudgetMinor: null, projectedClientSpendMinor: null, liveSessionStartedAt } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(ready).success).toBe(true);
    for (const invalid of [{ liveSessionStartedAt: undefined }, { liveSessionStartedAt: "2026-03-06 07:17:00" },
      { liveSessionId: null }, { autoDetectLive: undefined }, { waitingForLive: true }, { spendMinor: 0 }]) {
      expect(budgetAutoStatusSchema.safeParse({ ...ready, preview: { ...ready.preview, ...invalid } }).success).toBe(false);
    }
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    expect(getAutoArmPreview({ ...ready, blockers: ["LINE_NOT_READY"] }, sampleNumericCampaign, now)).toBeNull();
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      expectedLiveSessionId: sampleLiveSessionId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, autoDetectLive: true } as const;
    expect(buildAutoArmDraft(ready, ready.preview, 30)).toMatchObject({ input, liveSessionStartedAt });
    const statusHtml = renderToStaticMarkup(<AutoBudgetStatusBody data={ready} campaignId={sampleNumericCampaign} now={now} />);
    expect(statusHtml).toContain("เริ่ม LIVE จริง");
    expect(statusHtml).toContain("07:17");
    expect(statusHtml).not.toContain("00:17");
    const bound = { ...ready, canArm: false, canStop: true,
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED", autoDetectLive: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(bound).success).toBe(true);
    expect(renderToStaticMarkup(<AutoBudgetControls clientId={clientId} campaignId={sampleNumericCampaign} data={bound}
      dataUpdatedAt={now} refresh={async () => null} variant="campaign-form" />)).toContain("ผูกห้อง LIVE แล้ว · รอยอดใช้");
    const post = vi.spyOn(http, "post").mockResolvedValueOnce({ data: { sessionId, startedAt: observedAt } })
      .mockResolvedValueOnce({ data: { stopped: true } });
    const request = { ...input, nativeAutoOff: true, noConcurrentChanges: true } as const;
    await expect(armBudgetAutoContinuous(clientId, request)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(stopBudgetAutoContinuous(clientId, sessionId)).resolves.toEqual({ stopped: true });
    expect(post.mock.calls).toEqual([[`/automation/budget/${clientId}/auto/arm`, request], [`/automation/budget/${clientId}/auto/stop`, { sessionId }]]);
  });

  it.each([null, sampleLiveSessionId] as const)("only adds exhausted-budget recovery to an explicitly flagged LIVE-detection draft (%j)", async expectedLiveSessionId => {
    const clientId = BUBPA_CAP_CLIENT_ID;
    const waiting = expectedLiveSessionId === null;
    const old = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, preview: { ...continuous.preview,
      status: waiting ? WAITING_FOR_LIVE : continuous.preview.status, liveSessionId: expectedLiveSessionId,
      spendMinor: waiting ? null : continuous.preview.spendMinor, waitingForLive: waiting, autoDetectLive: true } } satisfies BudgetAutoStatus;
    const ready = { ...old, preview: { ...old.preview, allowExhaustedRecovery: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(ready).success).toBe(true);
    const withoutDetection = { ...ready, preview: { ...ready.preview, autoDetectLive: undefined } };
    expect(budgetAutoStatusSchema.safeParse(withoutDetection).success).toBe(false);
    expect(getAutoArmPreview(withoutDetection, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    const input = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      expectedLiveSessionId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, autoDetectLive: true } as const;
    expect(buildAutoArmDraft(old, old.preview, 30)?.input).toEqual(input);
    expect(buildAutoArmDraft(ready, ready.preview, 30)?.input).toEqual({ ...input, allowExhaustedRecovery: true });
    const text = "หากยอดใช้แตะงบเต็มและห้องเดิมยัง LIVE จะเพิ่มได้แม้ยอดนิ่งหลังตรวจยืนยัน 2 รอบ";
    const readyHtml = renderToStaticMarkup(<AutoBudgetStatusBody data={ready} campaignId={sampleNumericCampaign} now={now} />);
    expect(readyHtml).toContain(text);
    expect(readyHtml).toContain("TikTok ยืนยันว่างบแคมเปญหมดก็ใช้กฎนี้ได้เมื่อยอดใช้ถึง 80%");
    const existing = { ...ready, canArm: false, canStop: true, continuousSession: { sessionId, startedAt: observedAt,
      status: "ARMED", waitingForLive: waiting, autoDetectLive: true } } satisfies BudgetAutoStatus;
    const previousHtml = renderToStaticMarkup(<AutoBudgetStatusBody data={existing} campaignId={sampleNumericCampaign} now={now} />);
    expect(previousHtml).not.toContain(text);
    expect(previousHtml).toContain("ให้หยุด Auto แล้วตรวจและยืนยันเปิดใหม่");
    const active = { ...existing, continuousSession: { ...existing.continuousSession, allowExhaustedRecovery: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(active).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...active, continuousSession: { ...active.continuousSession, autoDetectLive: undefined } }).success).toBe(false);
    expect(renderToStaticMarkup(<AutoBudgetStatusBody data={active} campaignId={sampleNumericCampaign} now={now} />)).toContain(text);
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: { sessionId, startedAt: observedAt } });
    const oldRequest = { ...input, nativeAutoOff: true, noConcurrentChanges: true } as const;
    const request = { ...oldRequest, allowExhaustedRecovery: true } as const;
    await expect(armBudgetAutoContinuous(clientId, { ...request, autoDetectLive: undefined })).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, oldRequest)).resolves.toEqual({ sessionId, startedAt: observedAt });
    await expect(armBudgetAutoContinuous(clientId, request)).resolves.toEqual({ sessionId, startedAt: observedAt });
    expect(post.mock.calls).toEqual([[`/automation/budget/${clientId}/auto/arm`, oldRequest], [`/automation/budget/${clientId}/auto/arm`, request]]);
  });

  it.each(([ASHOP_CAP_CLIENT_ID, KOOLKOOL_CAP_CLIENT_ID, BOOMKAN_CAP_CLIENT_ID, LUCKYANDRICH59_CAP_CLIENT_ID] as const).flatMap((clientId) =>
    [null, sampleLiveSessionId].map((expectedLiveSessionId) => ({ clientId, expectedLiveSessionId }))))(
    "requires a new exact review for Auto across rooms on $clientId ($expectedLiveSessionId)", async ({ clientId, expectedLiveSessionId }) => {
    const waiting = expectedLiveSessionId === null;
    const old = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, preview: { ...continuous.preview,
      status: waiting ? WAITING_FOR_LIVE : continuous.preview.status, liveSessionId: expectedLiveSessionId,
      spendMinor: waiting ? null : continuous.preview.spendMinor, waitingForLive: waiting, autoDetectLive: true } } satisfies BudgetAutoStatus;
    const ready = { ...old, preview: { ...old.preview, keepAutoAcrossRooms: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(ready).success).toBe(true);
    const withoutDetection = { ...ready, preview: { ...ready.preview, autoDetectLive: undefined } };
    expect(budgetAutoStatusSchema.safeParse(withoutDetection).success).toBe(false);
    expect(getAutoArmPreview(withoutDetection, sampleNumericCampaign, now)).toBeNull();
    expect(getAutoArmPreview(ready, sampleNumericCampaign, now)).toEqual(ready.preview);
    const oldDraft = buildAutoArmDraft(old, old.preview, 30)!;
    const readyDraft = buildAutoArmDraft(ready, ready.preview, 30)!;
    const common = { expectedCampaignId: sampleNumericCampaign, expectedBudgetMinor: 800_000, expectedPolicyRevision: 2,
      expectedLiveSessionId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, autoDetectLive: true } as const;
    expect(oldDraft.input).toEqual(common);
    expect(readyDraft.input).toEqual({ ...common, keepAutoAcrossRooms: true });
    expect(matchesAutoArmDraft(old, old.preview, oldDraft)).toBe(true);
    expect(matchesAutoArmDraft(ready, ready.preview, readyDraft)).toBe(true);
    expect(matchesAutoArmDraft(ready, ready.preview, oldDraft)).toBe(false);
    expect(matchesAutoArmDraft(old, old.preview, readyDraft)).toBe(false);
    const post = vi.spyOn(http, "post").mockResolvedValue({ data: { sessionId, startedAt: observedAt } });
    const request = { ...common, keepAutoAcrossRooms: true, nativeAutoOff: true, noConcurrentChanges: true } as const;
    await expect(armBudgetAutoContinuous(clientId, { ...request, autoDetectLive: undefined })).rejects.toThrow();
    await expect(armBudgetAutoContinuous(clientId, request)).resolves.toEqual({ sessionId, startedAt: observedAt });
    expect(post.mock.calls).toEqual([[`/automation/budget/${clientId}/auto/arm`, request]]);
  });

  it("keeps old consent until re-armed and leaves Stop available while persistent Auto waits or holds", () => {
    const clientId = BUBPA_CAP_CLIENT_ID;
    const waiting = { ...continuous, clientId, evidenceMode: VERIFIED_ROOM_SPEND_TREND, canArm: false, canStop: true, overviewState: "on",
      preview: { ...continuous.preview, status: WAITING_FOR_LIVE, liveSessionId: null, spendMinor: null,
        waitingForLive: true, autoDetectLive: true, keepAutoAcrossRooms: true },
      continuousSession: { sessionId, startedAt: observedAt, status: "ARMED", waitingForLive: true, autoDetectLive: true } } satisfies BudgetAutoStatus;
    const compact = (data: BudgetAutoStatus) => renderToStaticMarkup(<AutoBudgetControls clientId={clientId} campaignId={null} data={data}
      dataUpdatedAt={now} refresh={async () => null} variant="campaign-form" />);
    const detailed = (data: BudgetAutoStatus) => renderToStaticMarkup(<AutoBudgetStatusBody data={data} campaignId={sampleNumericCampaign} now={now} />);
    expect(compact(waiting)).toContain("เปิดแล้ว · กำลังตรวจหาห้อง LIVE");
    expect(detailed(waiting)).toContain("ให้หยุด Auto แล้วเปิดใหม่หนึ่งครั้ง");
    expect(detailed(waiting)).not.toContain("เปิดค้างเฉพาะแคมเปญนี้ข้ามห้อง LIVE");
    const persistent = { ...waiting, continuousSession: { ...waiting.continuousSession, keepAutoAcrossRooms: true } } satisfies BudgetAutoStatus;
    expect(budgetAutoStatusSchema.safeParse(persistent).success).toBe(true);
    expect(budgetAutoStatusSchema.safeParse({ ...persistent, continuousSession: { ...persistent.continuousSession, autoDetectLive: undefined } }).success).toBe(false);
    expect(compact(persistent)).toContain("เปิดอยู่ · รอห้อง LIVE");
    expect(detailed(persistent)).toContain("ใช้งบล่าสุดที่ TikTok ยืนยันโดยอัตโนมัติ");
    expect(detailed(persistent)).toContain("เมื่อเปลี่ยนงบ เพดาน หรือ ROI ที่ยืนยันได้ ระบบจะตรวจข้อมูลใหม่โดยไม่ต้องเปิด Auto ซ้ำ");
    expect(detailed(persistent)).toContain("ถ้ายังไม่ถึงเวลาแคมเปญหรือไม่มีห้อง LIVE ระบบจะรอ");
    expect(detailed(persistent)).toContain("จะไม่ย้ายไปแคมเปญอื่น");
    expect(detailed(persistent)).not.toContain("ไม่ย้ายไปห้องถัดไป");
    for (const [data, hold] of [
      [{ ...persistent, preview: null, continuousSession: { ...persistent.continuousSession, reason: "CAMPAIGN_NOT_VISIBLE" } }, "ยังไม่พบแคมเปญเดิม"],
      [{ ...persistent, preview: null, blockers: ["CAMPAIGN_SETTINGS_CHANGED"] }, "การตั้งค่าแคมเปญเปลี่ยน"],
      [{ ...persistent, preview: null, continuousSession: { ...persistent.continuousSession, reason: "AUTO_BASELINE_REVIEW" } }, "ยังยืนยันค่าตั้งต้นของรอบเดิมไม่ได้"],
      [{ ...persistent, preview: null, continuousSession: { ...persistent.continuousSession, reason: "CAP_REACHED" } }, "เพิ่มตามสูตรแล้วจะเกินเพดานงบ"],
    ] as const) {
      const parsed = budgetAutoStatusSchema.parse(data);
      expect(compact(parsed)).toContain(`เปิดอยู่ · พัก: ${hold}`);
      expect(detailed(parsed)).toContain(`เปิดอยู่ · พัก: ${hold}`);
      expect(compact(parsed)).toMatch(/role="switch" aria-checked="true" aria-label="Auto budget increase" class=/);
    }
    for (const [reason, label] of [["BELOW_THRESHOLD", "ยอดใช้ยังไม่ถึง 80% ของงบแคมเปญ"], ["CAP_REACHED", "เพิ่มตามสูตรแล้วจะเกินเพดานงบ"]] as const) {
      expect(detailed({ ...persistent, continuousSession: { ...persistent.continuousSession, reason } })).toContain(label);
    }
    const fenced = { ...persistent, overviewState: "blocked", continuousSession: { ...persistent.continuousSession,
      waitingForLive: false, status: "BLOCKED", reason: "OUTCOME_UNKNOWN" } } satisfies BudgetAutoStatus;
    expect(compact(fenced)).toContain("เปิดอยู่ · พักเพื่อตรวจข้อมูล");
    const rebasing = { ...persistent, preview: null,
      continuousSession: { ...persistent.continuousSession, waitingForLive: false, reason: "SPEND_UPDATE_PENDING" } } satisfies BudgetAutoStatus;
    expect(compact(rebasing)).toContain("เปิดอยู่ · กำลังตรวจข้อมูลล่าสุด");
    expect(compact(rebasing)).not.toContain("เปิดอยู่ · พัก");
    expect(compact(rebasing)).toMatch(/role="switch" aria-checked="true" aria-label="Auto budget increase" class=/);
    const awaitingLive = { ...persistent, preview: null,
      continuousSession: { ...persistent.continuousSession, reason: "LIVE_DELIVERY_UNVERIFIED" } } satisfies BudgetAutoStatus;
    expect(compact(awaitingLive)).toContain("เปิดอยู่ · รอห้อง LIVE");
    const stopped = { ...persistent, canStop: false, overviewState: "off",
      continuousSession: { ...persistent.continuousSession, waitingForLive: false, status: "STOPPED", reason: "CAP_CHANGED" } } satisfies BudgetAutoStatus;
    expect(compact(stopped)).toContain('aria-checked="false"');
    expect(compact(stopped)).not.toContain("เปิดอยู่ ·");
    expect(detailed(stopped)).toContain("รอบ Auto ก่อนหน้า: หยุดแล้ว");
    expect(detailed(stopped)).toContain("เมื่อคุณยืนยันเปิด:");
  });
});
