import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { automationOverviewSchema, PILOT_BUDGET_CLIENT_ID, type AutomationClient } from "@/api/automation";
import { fetchScopedCampaignControlStatus } from "@/api/automationCampaign";
import { automationCampaignsTodayPath, automationCampaignsTodaySchema, fetchAutomationCampaignsToday, type AutomationCampaignToday } from "@/api/automationCampaignsToday";
import { http } from "@/api/client";
import { buildCreatorOverviewRow } from "@/lib/creatorOverview";
import { allowedLifecycleIntent, campaignDisplayBinding, campaignsTodayForClient, CreatorAccountCampaigns, CreatorCampaignBreakdownRows, endedTodayRow, mergeCampaignDisplay, visibleCampaignBreakdown } from "./CreatorCampaignDialog";
import { CreatorOverviewTableView } from "./CreatorOverviewTable";

const instant = "2026-11-08T07:00:00Z";
const now = Date.parse(instant) + 500;
const client: AutomationClient = {
  clientId: PILOT_BUDGET_CLIENT_ID, advertiserId: "test-adv", tiktokAccountId: "test-tt", displayName: "Synthetic Ppan",
  access: "verified", observedAt: instant, reportingDate: "2026-11-08", campaign: null, capMinor: null,
  actions: { start: false, pause: false, increaseBudget: false, decreaseBudget: false, auto: false },
};
const active: AutomationCampaignToday = {
  campaignId: "12345678", campaignName: "Active today", operationStatus: "ENABLE", dailyBudgetMinor: 600_000,
  targetRoi: 4, spendMinor: 100_000, gmvMinor: 250_000, roi: 2.5, activityToday: true,
  scheduleStartAt: instant, scheduleEndAt: null,
};
const stopped: AutomationCampaignToday = { ...active, campaignId: "12345679", campaignName: "Stopped today", operationStatus: "DISABLE" };
const payload = { schemaVersion: 1, checkedAt: instant, clientId: client.clientId, reportingDate: client.reportingDate,
  observedAt: instant, coverage: "complete", campaigns: [active, stopped] } as const;

afterEach(() => vi.restoreAllMocks());

describe("Creator campaign picker", () => {
  it("accepts an optional multi-campaign review hint without inventing a selected financial campaign",()=>{
    const value=automationOverviewSchema.parse({schemaVersion:1,checkedAt:instant,coverage:"configured-creators-only",clients:[{...client,access:"unavailable",campaignReviewRequired:true}]});
    expect(value.clients[0]?.campaignReviewRequired).toBe(true);expect(value.clients[0]?.campaign).toBeNull();
  });
  it("parses bounded foreign display rows separately and ignores malformed, duplicate, cross-colliding or privileged extras",()=>{
    const foreign={campaignId:"12345699",campaignName:"Another Creator",operationStatus:"ENABLE",kind:"creator",reason:"DIFFERENT_CREATOR_IDENTITY"};
    const value=automationCampaignsTodaySchema.parse({...payload,readOnlyCampaigns:[foreign]});
    expect(value.readOnlyCampaigns).toEqual([foreign]);expect(value.campaigns).toEqual([active,stopped]);
    for(const readOnlyCampaigns of [[{...foreign,kind:"shop"}],[{...foreign,reason:"OWN"}],[{...foreign,budgetMinor:100}],
      [foreign,foreign],[{...foreign,campaignId:active.campaignId}],Array.from({length:11},(_,i)=>({...foreign,campaignId:String(12345690+i)}))]){
      const safe=automationCampaignsTodaySchema.parse({...payload,readOnlyCampaigns});
      expect(safe.readOnlyCampaigns).toBeUndefined();expect(safe.campaigns).toEqual([active,stopped]);expect(safe.coverage).toBe("partial");
    }
  });
  it("merges a fresh same-binding overview and prior read into partial display only, never writable candidates",()=>{
    const currentClient={...client,campaign:{campaignId:"12345699",campaignName:"New current",campaignStatus:"ACTIVE",dailyBudgetMinor:500_000,
      spendMinor:0,targetRoi:4,currency:"THB"}} satisfies AutomationClient;
    const binding=campaignDisplayBinding(currentClient,1,now),data=automationCampaignsTodaySchema.parse(payload);
    const merged=mergeCampaignDisplay({client:currentClient,userId:1,now,
      current:{binding,data:{...data,coverage:"partial",campaigns:[stopped]}},previous:{binding,data}});
    expect(merged.rows.map(row=>row.campaignId)).toEqual([stopped.campaignId,active.campaignId,"12345699"]);
    expect(merged.writableRows).toEqual([stopped]);
    for(const row of merged.rows.filter(row=>row.displayOnly))expect(allowedLifecycleIntent(row,client.clientId,false,now)).toBeNull();
    const failed=mergeCampaignDisplay({client:currentClient,userId:1,now,previous:{binding,data},readFailed:true});
    expect(failed.writableRows).toEqual([]);expect(failed.rows.every(row=>row.displayOnly)).toBe(true);
    const complete=mergeCampaignDisplay({client:currentClient,userId:1,now,current:{binding,data:{...data,campaigns:[]}}});
    expect(complete.rows).toEqual([]); // a verified complete response is not overridden
  });
  it("does not reuse prior identities, users, days, or expired observations",()=>{
    const data=automationCampaignsTodaySchema.parse(payload),binding=campaignDisplayBinding(client,1,now);
    for(const previous of [{binding:"another-binding",data},{binding,data:{...data,reportingDate:"2026-11-07"}},
      {binding,data:{...data,observedAt:"2026-11-08T06:54:00Z"}}]){
      expect(mergeCampaignDisplay({client,userId:1,now,previous,readFailed:true}).rows).toEqual([]);
    }
    expect(mergeCampaignDisplay({client,userId:2,now,previous:{binding,data},readFailed:true}).rows).toEqual([]);
    expect(mergeCampaignDisplay({client:{...client,tiktokAccountId:"new-binding"},userId:1,now,previous:{binding,data},readFailed:true}).rows).toEqual([]);
  });
  it("lets fresh foreign identity evidence suppress stale own rows and overview fallbacks for those IDs",()=>{
    const currentClient={...client,campaign:{campaignId:active.campaignId,campaignName:active.campaignName,campaignStatus:"ACTIVE",dailyBudgetMinor:600_000,
      spendMinor:0,targetRoi:4,currency:"THB"}} satisfies AutomationClient;
    const binding=campaignDisplayBinding(currentClient,1,now),data=automationCampaignsTodaySchema.parse(payload);
    const foreign={campaignId:active.campaignId,campaignName:"Other Creator now",operationStatus:"ENABLE",kind:"creator",reason:"DIFFERENT_CREATOR_IDENTITY"} as const;
    const merged=mergeCampaignDisplay({client:currentClient,userId:1,now,previous:{binding,data},
      current:{binding,data:{...data,coverage:"partial",campaigns:[stopped],readOnlyCampaigns:[foreign]}}});
    expect(merged.rows.map(row=>row.campaignId)).toEqual([stopped.campaignId]);expect(merged.writableRows).toEqual([stopped]);
    expect(merged.readOnlyCampaigns).toEqual([foreign]);
  });
  it("renders other identities in a separate read-only section with no control or metric authority",()=>{
    const queries=new QueryClient(),foreign={campaignId:"12345699",campaignName:"Foreign channel",operationStatus:"ENABLE",kind:"creator",reason:"DIFFERENT_CREATOR_IDENTITY"};
    queries.setQueryData(["automation","campaigns-today",1,client.clientId,client.advertiserId,client.tiktokAccountId,"2026-11-08"],
      automationCampaignsTodaySchema.parse({...payload,readOnlyCampaigns:[foreign]}),{updatedAt:now});
    const html=renderToStaticMarkup(<QueryClientProvider client={queries}><CreatorOverviewTableView rows={[buildCreatorOverviewRow(client,{},now)]}
      expanded={new Set([client.clientId])} hidden={new Set()} sort={{key:"displayName",direction:"ascending"}} onToggleExpand={()=>{}} onSort={()=>{}}
      renderExpanded={(_row,layout)=><CreatorAccountCampaigns layout={layout} client={{...client,campaignReviewRequired:true}} userId={1} now={now} onRefreshCampaign={()=>{}} onSync={async()=>null}/>}/></QueryClientProvider>);
    expect(html).toContain("ระบบไม่เลือกแคมเปญสำหรับ Auto เอง");
    const section=html.match(/<section aria-label="แคมเปญ Creator ช่องอื่นใน Ad Account นี้".*?<\/section>/)?.[0]??"";
    expect(section).toContain("Foreign channel");expect(section).toContain("12345699");
    expect(section).not.toMatch(/<button|<input|<form|฿|role="switch"/);queries.clear();
  });
  it("keeps actual ROI and target separate and rejects duplicate rows or unverified stopped activity", () => {
    const parsed = automationCampaignsTodaySchema.parse(payload);
    expect(parsed.campaigns[1]).toMatchObject({ operationStatus: "DISABLE", roi: 2.5, targetRoi: 4 });
    for (const campaigns of [[active, active], [active, { ...stopped, activityToday: false }], [active, { ...stopped, roi: 4 }]]) {
      expect(automationCampaignsTodaySchema.safeParse({ ...payload, campaigns }).success).toBe(false);
    }
  });

  it("drops cross-account, stale, or prior-day reports", () => {
    const data = automationCampaignsTodaySchema.parse(payload);
    expect(campaignsTodayForClient(data, client, now)).toBe(data);
    expect(campaignsTodayForClient({ ...data, clientId: "another-creator" }, client, now)).toBeNull();
    expect(campaignsTodayForClient({ ...data, reportingDate: "2026-11-07" }, client, now)).toBeNull();
    expect(campaignsTodayForClient(data, client, now + 301_000)).toBeNull();
  });

  it("routes the switch only to an eligible Ppan row, never resumes alongside an enabled campaign", () => {
    expect(allowedLifecycleIntent(active, client.clientId, true, now)).toBe("PAUSE");
    expect(allowedLifecycleIntent(stopped, client.clientId, false, now)).toBe("RESUME");
    expect(allowedLifecycleIntent(stopped, client.clientId, true, now)).toBeNull();
    expect(allowedLifecycleIntent(active, "srihiw", true, now)).toBeNull();
    expect(allowedLifecycleIntent({ ...stopped, operationStatus: "DELETE" }, client.clientId, false, now)).toBeNull();
    const expired = { ...active, scheduleEndAt: instant };
    expect(endedTodayRow(expired, now)).toBe(true);
    expect(allowedLifecycleIntent(expired, client.clientId, true, now)).toBeNull();
  });

  it("loads history and a selected lifecycle candidate through scoped GET only", async () => {
    const exact = { clientId: client.clientId, mode: "dry-run", campaign: { campaignId: active.campaignId, campaignName: active.campaignName,
      operationStatus: "ENABLE", roiTargetTenths: 40, observedAt: instant }, capabilities: { setRoi: true, pause: true, resume: false, create: false },
      blocker: null, actionModes: { setRoi: "dry-run", pause: "dry-run", resume: "dry-run" } };
    const get = vi.spyOn(http, "get").mockResolvedValueOnce({ data: payload }).mockResolvedValueOnce({ data: exact }).mockResolvedValueOnce({ data: exact });
    const post = vi.spyOn(http, "post");
    await expect(fetchAutomationCampaignsToday(client.clientId)).resolves.toMatchObject({ clientId: client.clientId });
    await expect(fetchScopedCampaignControlStatus(active.campaignId)).resolves.toMatchObject({ campaign: { campaignId: active.campaignId } });
    await expect(fetchScopedCampaignControlStatus(stopped.campaignId)).rejects.toMatchObject({ code: "SCHEMA_MISMATCH" });
    expect(get.mock.calls.map(([path]) => path)).toEqual([`/automation/campaigns/${client.clientId}`, `/automation/campaign/status/${active.campaignId}`, `/automation/campaign/status/${stopped.campaignId}`]);
    expect(() => automationCampaignsTodayPath("../another")).toThrow();
    expect(post).not.toHaveBeenCalled();
  });

  it("keeps the create and edit form unmounted until requested from the expanded row", () => {
    const queryClient = new QueryClient();
    const html = renderToStaticMarkup(<QueryClientProvider client={queryClient}>
      <CreatorOverviewTableView rows={[buildCreatorOverviewRow(client, {}, now)]} expanded={new Set([client.clientId])} hidden={new Set()}
        sort={{ key: "displayName", direction: "ascending" }} onToggleExpand={() => {}} onSort={() => {}}
        renderExpanded={(_row, layout) => <CreatorAccountCampaigns layout={layout} client={{ ...client, tiktokUsername: "fixture_creator" }}
          userId={1} now={now} onRefreshCampaign={() => {}} onSync={async () => null} />} />
    </QueryClientProvider>);
    expect(html).toContain("@fixture_creator");
    expect(html).toContain("แบบร่างแคมเปญ");
    expect(html).toContain("Daily Ceiling");
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain("LIVE ROI Target");
    queryClient.clear();
  });

  it.each(["allmars77", "srihiw", "myushop4"])("offers account Auto review even when %s has an enabled row", (clientId) => {
    const managed = { ...client, clientId };
    const queryClient = new QueryClient();
    queryClient.setQueryData(["automation", "campaigns-today", 1, clientId, managed.advertiserId, managed.tiktokAccountId, "2026-11-08"],
      automationCampaignsTodaySchema.parse({ ...payload, clientId }), { updatedAt: now });
    const post = vi.spyOn(http, "post");
    const html = renderToStaticMarkup(<QueryClientProvider client={queryClient}>
      <CreatorOverviewTableView rows={[buildCreatorOverviewRow(managed, {}, now)]} expanded={new Set([clientId])} hidden={new Set()}
        sort={{ key: "displayName", direction: "ascending" }} onToggleExpand={() => {}} onSort={() => {}}
        renderExpanded={(_row, layout) => <CreatorAccountCampaigns layout={layout} client={managed}
          userId={1} now={now} onRefreshCampaign={() => {}} onSync={async () => null} />} />
    </QueryClientProvider>);
    expect(html).toContain("Active today");
    expect(html).toContain("จัดการ Auto Budget ของบัญชี");
    expect(html).not.toContain("Auto Budget Increase");
    expect(queryClient.getQueryCache().find({ queryKey: ["automation", "budget-auto-status", 1, clientId, null] })).toBeUndefined();
    expect(post).not.toHaveBeenCalled();
    queryClient.clear();
  });

  it("keeps monitoring-only daily rows visible without exposing any campaign controls", () => {
    const readonly = { ...client, tiktokUsername: "fixture_creator", tiktokAccountId: null, monitoringOnly: true };
    expect(automationOverviewSchema.parse({ schemaVersion: 1, checkedAt: instant, coverage: "configured-creators-only", clients: [readonly] }).clients[0]).toMatchObject({ tiktokAccountId: null, monitoringOnly: true });
    const queryClient = new QueryClient();
    queryClient.setQueryData(["automation", "campaigns-today", 1, client.clientId, client.advertiserId, null, "2026-11-08"], automationCampaignsTodaySchema.parse(payload), { updatedAt: now });
    const html = renderToStaticMarkup(<QueryClientProvider client={queryClient}>
      <CreatorOverviewTableView rows={[buildCreatorOverviewRow(readonly, {}, now)]} expanded={new Set([client.clientId])} hidden={new Set()}
        sort={{ key: "displayName", direction: "ascending" }} onToggleExpand={() => {}} onSort={() => {}}
        renderExpanded={(_row, layout) => <CreatorAccountCampaigns layout={layout} client={readonly}
          userId={1} now={now} onRefreshCampaign={() => {}} onSync={async () => null} />} />
    </QueryClientProvider>);
    expect(html).toContain("@fixture_creator");
    expect(html).toContain("ติดตามเท่านั้น");
    expect(html).toContain("Active today");
    expect(html).toContain("Stopped today");
    // The shared table may label its read-only column Daily Ceiling; that is
    // not an account editor or permission to operate a monitoring-only row.
    expect(html).not.toMatch(/role="switch"|แก้ไข Active today|แบบร่างแคมเปญ|จัดการ Auto Budget ของบัญชี/);
    expect(html).not.toContain("<input");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("data-creator-automation-settings=");
    queryClient.clear();
  });

  it("includes verified activity even with zero/null Cost, but not an ended no-activity row", () => {
    const noCost = { ...stopped, campaignId: "12345681", spendMinor: 0, roi: null };
    const noReport = { ...stopped, campaignId: "12345682", spendMinor: null, roi: null };
    const liveWithoutSpend = { ...active, spendMinor: 0, roi: null };
    const endedNoActivity={...active,campaignId:"12345683",scheduleEndAt:instant,activityToday:false,spendMinor:0,roi:null};
    expect(visibleCampaignBreakdown([stopped, noCost, noReport, liveWithoutSpend,endedNoActivity], now).map((row) => row.campaignId))
      .toEqual([active.campaignId, stopped.campaignId,noCost.campaignId,noReport.campaignId]);
  });

  it("shows an expired but still ENABLE campaign as ended and its switch off", () => {
    const expired = { ...active, scheduleStartAt: "2026-11-08T06:00:00Z", scheduleEndAt: instant };
    const html = renderToStaticMarkup(<CreatorOverviewTableView rows={[buildCreatorOverviewRow(client, {}, now)]} expanded={new Set([client.clientId])}
      hidden={new Set()} sort={{ key: "displayName", direction: "ascending" }} onToggleExpand={() => {}} onSort={() => {}}
      renderExpanded={(_row, layout) => <CreatorCampaignBreakdownRows layout={layout} rows={[expired]} clientId={client.clientId} now={now} onEdit={() => {}} onLifecycle={() => {}} />} />);
    expect(html).toContain("จบแล้ว");
    expect(html).toMatch(/role="switch" aria-label="หมดเวลา Active today" aria-checked="false" disabled=""/);
  });

  it("shares the Creator headers and places switch, name, ID and edit together in that order", () => {
    const html = renderToStaticMarkup(<CreatorOverviewTableView rows={[buildCreatorOverviewRow(client, {}, now)]} expanded={new Set([client.clientId])} hidden={new Set()}
      sort={{ key: "displayName", direction: "ascending" }} onToggleExpand={() => {}} onSort={() => {}}
      renderExpanded={(_row, layout) => <CreatorCampaignBreakdownRows layout={layout} rows={[{ ...active, skuOrders: 5, liveViews: 20 },
        { ...stopped, viewerBoostBudgetMinor: 125_000 }]} clientId={client.clientId} now={now} onEdit={() => {}} onLifecycle={() => {}} />} />);
    const identity = html.match(/<div data-campaign-identity\b[^>]*>(.*?)<\/div>/)?.[1] ?? "";
    const positions = ['role="switch"', `>${active.campaignName}<`, `ดู Campaign ID ${active.campaignId}`, `แก้ไข ${active.campaignName}`].map((piece) => identity.indexOf(piece));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(html.match(/<thead\b/g)).toHaveLength(1);
    expect(html.indexOf(">TikTok account<")).toBeLessThan(html.indexOf(">Status<"));
    expect(html.indexOf(">Status<")).toBeLessThan(html.indexOf(">Viewer Boost<"));
    expect(html.indexOf(">Viewer Boost<")).toBeLessThan(html.indexOf(">Cost<"));
    for (const item of [active.campaignId, stopped.campaignId, "฿1,000.00", "฿2,500.00", "2.50×", "฿200.00", "฿50.00", "฿1,250.00", ">Live<", ">ปิด<"]) expect(html).toContain(item);
  });
});
