import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach,describe,expect,it,vi } from "vitest";
import { PILOT_BUDGET_CLIENT_ID,type AutomationClient } from "@/api/automation";
import { ALLMARS77_CAP_CLIENT_ID,VERIFIED_ROOM_SPEND_TREND,type BudgetAutoStatus } from "@/api/automationBudget";
import { http } from "@/api/client";
import { CreatorAutomationSettingsBody,CreatorAutomationSettingsButton } from "./CreatorAutomationSettings";

const readAt="2026-11-30T01:00:00.000Z",campaignId="1883212866504753";
const client={clientId:ALLMARS77_CAP_CLIENT_ID,displayName:"Allmars77",advertiserId:"7677883232544768020",tiktokAccountId:"7195067210283515905",
  tiktokUsername:"allmars77",access:"verified",observedAt:readAt,reportingDate:"2026-11-30",campaign:null,capMinor:null,
  actions:{start:false,pause:false,increaseBudget:false,decreaseBudget:false,auto:false}} satisfies AutomationClient;
const auto={clientId:ALLMARS77_CAP_CLIENT_ID,mode:"live",strategy:"continuous",evidenceMode:VERIFIED_ROOM_SPEND_TREND,
  grant:null,continuousSession:null,canArm:true,canStop:false,overviewState:"off",blockers:[],
  preview:{campaignId,status:"BELOW_THRESHOLD",currentBudgetMinor:30_000,spendMinor:20_000,thresholdMinor:24_000,
    targetBudgetMinor:null,projectedClientSpendMinor:null,policyRevision:1,observedAt:readAt,
    liveSessionId:"1234567890123456",autoDetectLive:true,keepAutoAcrossRooms:true}} satisfies BudgetAutoStatus;
afterEach(()=>vi.restoreAllMocks());
describe("Creator account automation settings",()=>{
  it.each([PILOT_BUDGET_CLIENT_ID,"srihiw","nnshop5719","ashopbytheta","myushop4","bubpa_shop189","koolkool888","boomkan","luckyandrich59","allmars77"])(
    "offers one compact accessible primary-row button for managed %s without mounting controls",clientId=>{
      const post=vi.spyOn(http,"post"),html=renderToStaticMarkup(<CreatorAutomationSettingsButton client={{...client,clientId}} userId={4}/>);
      expect(html).toContain(`data-creator-automation-settings="${clientId}"`);
      expect(html).toContain('aria-label="Auto / เพดาน · @allmars77"');expect(html).toContain('aria-haspopup="dialog"');
      expect(html).toContain('aria-expanded="false"');expect(html).toContain("h-7");expect(html).toContain("text-[10px]");
      expect(html.match(/<button\b/g)).toHaveLength(1);expect(html).not.toContain("<input");expect(post).not.toHaveBeenCalled();
    });
  it("does not offer financial settings to monitoring-only or unreviewed scopes",()=>{
    for(const value of [{...client,monitoringOnly:true},{...client,tiktokAccountId:null},{...client,clientId:"unreviewed"}]){
      expect(renderToStaticMarkup(<CreatorAutomationSettingsButton client={value} userId={4}/>)).toBe("");
      expect(renderToStaticMarkup(<CreatorAutomationSettingsBody client={value} userId={4}/>)).toBe("");
    }
  });
  it("shows both sections with a direct ceiling input and fresh scoped Auto review, even with no overview campaign",()=>{
    vi.spyOn(Date,"now").mockReturnValue(Date.parse(readAt));const post=vi.spyOn(http,"post"),queries=new QueryClient();
    queries.setQueryData(["automation","cap-status",4,client.clientId],{clientId:client.clientId,capEditAllowed:true,
      cap:{revision:1,campaignCapMinor:300_000,clientDailyCapMinor:300_000,readAt,locked:false}});
    queries.setQueryData(["automation","budget-auto-status",4,client.clientId,null],auto);
    const html=renderToStaticMarkup(<QueryClientProvider client={queries}><CreatorAutomationSettingsBody client={client} userId={4}/></QueryClientProvider>);
    expect(html).toContain("Daily Ceiling");expect(html).toContain("Auto Budget Increase");
    expect(html).toContain("<input");expect(html).toContain("3,000");expect(html).toContain("ตรวจเพดานใหม่");
    expect(html).toContain("ตรวจเงื่อนไขก่อนเปิด Auto ต่อเนื่อง");expect(html).not.toContain('role="tab"');
    expect(html).not.toContain("ยืนยันเพดานใหม่");expect(html).not.toContain("ยืนยันเปิด Auto ค้าง · ใช้เงินจริง");
    expect(post).not.toHaveBeenCalled();queries.clear();
  });
  it("keeps both read-only sections visible while fresh data is unavailable",()=>{
    const post=vi.spyOn(http,"post"),queries=new QueryClient();
    const html=renderToStaticMarkup(<QueryClientProvider client={queries}><CreatorAutomationSettingsBody client={client} userId={4}/></QueryClientProvider>);
    expect(html).toContain("Daily Ceiling");expect(html).toContain("Auto Budget Increase");
    expect(html).not.toContain("ยืนยันเปิด Auto");expect(html).not.toContain("ยืนยันเพดานใหม่");expect(post).not.toHaveBeenCalled();queries.clear();
  });
});
