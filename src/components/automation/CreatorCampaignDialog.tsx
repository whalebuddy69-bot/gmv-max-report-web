import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Pencil, Plus, RefreshCw } from "lucide-react";
import { isMonitoringOnlyCreator, PILOT_BUDGET_CLIENT_ID, type AutomationClient, type AutomationOverview } from "@/api/automation";
import { fetchAutomationCampaignsToday, type AutomationCampaignToday, type AutomationCampaignsToday } from "@/api/automationCampaignsToday";
import { isBudgetCapClientId } from "@/api/automationBudget";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { bangkokDay, isFreshAutomationClient } from "@/lib/automation";
import { formatBudgetBaht, parseBudgetBaht } from "@/lib/automationBudget";
import { formatValue } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AutoBudgetStatusPanel } from "./AutoBudgetStatusPanel";
import { AutomationSwitchTrack } from "./AutomationDisclosure";
import { CampaignControlPanel, hasPendingCampaignOperation, parseCampaignRoiTenths } from "./CampaignControlPanel";
import { CreatorAccountCeiling } from "./CreatorAccountCeiling";
import { CreatorCampaignEditPanel, CreatorCampaignFormSection } from "./CreatorOverviewEdit";
import { CreatorCampaignAlignedRows, CreatorOverviewExpansionRow, type CreatorOverviewExpansionLayout } from "./CreatorOverviewTable";

type DialogProps = {
  layout: CreatorOverviewExpansionLayout;
  client: AutomationClient;
  userId: number;
  now: number;
  onRefreshCampaign: () => void;
  onSync: () => Promise<AutomationOverview | null>;
};
type Row = Omit<AutomationCampaignToday, "scheduleStartAt" | "scheduleEndAt"> & {
  scheduleStartAt?: string | null; scheduleEndAt?: string | null;
  displayOnly?: true; displaySource?: "overview" | "previous";
};
type ScopedSnapshot = {binding:string;data:AutomationCampaignsToday};
type Screen = { type: "edit"; id: string } | { type: "create" } | { type: "recovery" } | { type: "lifecycle"; row: Row; action: "PAUSE" | "RESUME" };
const numericCampaign = /^[1-9]\d{5,30}$/;

export function campaignsTodayForClient(data: AutomationCampaignsToday | undefined, client: AutomationClient, now: number) {
  if (!data || data.clientId !== client.clientId || data.reportingDate !== bangkokDay(now) || data.coverage === "unavailable" || !data.observedAt) return null;
  const age = now - Date.parse(data.observedAt);
  return age >= -30_000 && age <= 300_000 ? data : null;
}

function overviewFallback(client: AutomationClient, now: number): Row[] {
  const campaign = isFreshAutomationClient(client, now) ? client.campaign : null;
  if (!campaign) return [];
  return [{ campaignId: campaign.campaignId, campaignName: campaign.campaignName, operationStatus: "ENABLE",displayOnly:true,displaySource:"overview",
    dailyBudgetMinor: campaign.dailyBudgetMinor, targetRoi: campaign.targetRoi, spendMinor: campaign.spendMinor, gmvMinor: null,
    viewerBoostBudgetMinor: campaign.viewerBoostBudgetMinor,
    roi: null, activityToday: (campaign.spendMinor ?? 0) > 0,
    scheduleStartAt: campaign.scheduleStartAt, scheduleEndAt: campaign.scheduleEndAt }];
}

export function campaignDisplayBinding(client:AutomationClient,userId:number,now:number) {
  return JSON.stringify([userId,client.clientId,client.advertiserId,client.tiktokAccountId,bangkokDay(now)]);
}

/** Read-only fallbacks never become an editor, lifecycle or Auto-selection candidate. */
export function mergeCampaignDisplay({client,userId,now,current,previous,readFailed=false}: {
  client:AutomationClient;userId:number;now:number;current?:ScopedSnapshot;previous?:ScopedSnapshot;readFailed?:boolean;
}) {
  const binding=campaignDisplayBinding(client,userId,now);
  const accept=(value:ScopedSnapshot|undefined)=>value?.binding===binding?campaignsTodayForClient(value.data,client,now):null;
  const snapshot=accept(current),prior=accept(previous);
  const readOnlyCampaigns=snapshot?.readOnlyCampaigns??[];
  const foreignIds=new Set(readOnlyCampaigns.map(row=>row.campaignId));
  const own=(snapshot?.campaigns??[]).filter(row=>!foreignIds.has(row.campaignId));
  const writableRows:Row[]=!readFailed?own:[];
  const rows:Row[]=own.map(row=>readFailed?{...row,displayOnly:true,displaySource:"previous"}:row);
  const incomplete=readFailed||!snapshot||snapshot.coverage==="partial";
  if(incomplete){
    const ids=new Set(rows.map(row=>row.campaignId));
    for(const row of prior?.campaigns??[])if(!ids.has(row.campaignId)&&!foreignIds.has(row.campaignId)){
      rows.push({...row,displayOnly:true,displaySource:"previous"});ids.add(row.campaignId);
    }
    for(const row of overviewFallback(client,now))if(!ids.has(row.campaignId)&&!foreignIds.has(row.campaignId)){rows.push(row);ids.add(row.campaignId);}
  }
  return {rows,writableRows,snapshot,coverage:snapshot&&!readFailed?snapshot.coverage:rows.length?"partial":"unavailable",
    readOnlyCampaigns};
}

export function endedTodayRow(row: Row, now: number) {
  return row.operationStatus !== "ENABLE" || (row.scheduleEndAt != null && Date.parse(row.scheduleEndAt) <= now);
}

export function allowedLifecycleIntent(row: Row, clientId: string, hasEnabled: boolean, now: number) {
  if (row.displayOnly || clientId !== PILOT_BUDGET_CLIENT_ID || !numericCampaign.test(row.campaignId) || row.operationStatus === "DELETE" ||
      (row.scheduleEndAt != null && Date.parse(row.scheduleEndAt) <= now)) return null;
  if (row.operationStatus === "ENABLE") return "PAUSE";
  return hasEnabled ? null : "RESUME";
}

export function visibleCampaignBreakdown(rows: readonly Row[], now: number) {
  // Keep an enabled campaign available to manage even if it has not spent yet.
  // Verified activity may exist before Cost arrives. It is never replaced by a fabricated zero.
  return rows.filter((row) => !endedTodayRow(row, now) || (row.spendMinor ?? 0) > 0 || row.activityToday)
    .sort((a, b) => Number(endedTodayRow(a, now)) - Number(endedTodayRow(b, now)) ||
      (b.spendMinor ?? -1) - (a.spendMinor ?? -1) || a.campaignId.localeCompare(b.campaignId));
}

function CampaignToggle({ row, action, now, onLifecycle }: {
  row: Row; action: "PAUSE" | "RESUME" | null; now: number; onLifecycle: (row: Row, action: "PAUSE" | "RESUME", source: HTMLButtonElement) => void;
}) {
  const enabled = !endedTodayRow(row, now);
  const expired = row.operationStatus === "ENABLE" && !enabled;
  return <button type="button" role="switch" aria-label={`${expired ? "หมดเวลา" : enabled ? "ปิด" : "เปิดอีกครั้ง"} ${row.campaignName}`} aria-checked={enabled} disabled={!action}
    title={expired ? "แคมเปญหมดเวลาแล้ว" : !action ? "ยังสลับสถานะรายการนี้จากเว็บไม่ได้" : "เปิดหน้าตรวจและยืนยัน"}
    onClick={(event) => { if (action) onLifecycle(row, action, event.currentTarget); }}
    className="inline-flex h-8 shrink-0 items-center rounded-md px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-45">
    <span aria-hidden className={cn("relative block h-3.5 w-6 rounded-full", enabled ? "bg-primary" : "bg-muted-foreground/45")}>
      <span className={cn("absolute left-0.5 top-0.5 size-2.5 rounded-full bg-white shadow-sm", enabled && "translate-x-2.5")} />
    </span>
  </button>;
}

export function CreatorCampaignBreakdownRows({ layout, rows, clientId, now, monitoringOnly = false, onEdit, onLifecycle }: {
  layout: CreatorOverviewExpansionLayout; rows: readonly Row[]; clientId: string; now: number;
  monitoringOnly?: boolean;
  onEdit: (row: Row, source: HTMLButtonElement) => void; onLifecycle: (row: Row, action: "PAUSE" | "RESUME", source: HTMLButtonElement) => void;
}) {
  const hasEnabled = rows.some((row) => row.operationStatus === "ENABLE");
  return <CreatorCampaignAlignedRows layout={layout} rows={visibleCampaignBreakdown(rows, now)} now={now} renderIdentity={(row) => (
    <div data-campaign-identity className="flex min-w-0 items-center gap-0.5 whitespace-nowrap sm:gap-1">
      {!monitoringOnly && !row.displayOnly && <CampaignToggle row={row} action={allowedLifecycleIntent(row, clientId, hasEnabled, now)} now={now} onLifecycle={onLifecycle} />}
      <span className="min-w-0 truncate text-[11px] font-semibold leading-tight" title={row.campaignName}>{row.campaignName}</span>
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="h-8 max-w-[8ch] shrink-0 px-1 font-mono text-[9px] text-muted-foreground underline decoration-dotted underline-offset-2 lg:max-w-[19ch]"
            aria-label={`ดู Campaign ID ${row.campaignId} ของ ${row.campaignName}`} title={`Campaign ID: ${row.campaignId}`}>
            <span aria-hidden className="lg:hidden">{row.campaignId.length > 7 ? `…${row.campaignId.slice(-5)}` : row.campaignId}</span>
            <span aria-hidden className="hidden min-w-0 truncate lg:block">{row.campaignId}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label="รายละเอียดแคมเปญ" className="max-w-[calc(100vw-1rem)] space-y-1 px-2.5 py-2 text-xs">
          <p className="break-words font-semibold">{row.campaignName}</p>
          <p className="text-muted-foreground">Campaign ID <span className="select-all break-all font-mono text-foreground">{row.campaignId}</span></p>
        </PopoverContent>
      </Popover>
      {row.displayOnly && <span className="shrink-0 rounded bg-muted px-1 text-[9px] font-normal text-muted-foreground">อ่านอย่างเดียว · {row.displaySource==="previous"?"รอบก่อน":"ภาพรวม"}</span>}
      {!monitoringOnly && !row.displayOnly && <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0 text-primary" aria-label={`แก้ไข ${row.campaignName}`} title="แก้ไขแคมเปญ" onClick={(event) => onEdit(row, event.currentTarget)}>
        <Pencil className="size-3.5" aria-hidden />
      </Button>}
    </div>
  )} />;
}

function OptionalAccountAuto({ client, userId }: { client: AutomationClient; userId: number }) {
  const [open, setOpen] = useState(false);
  if (isMonitoringOnlyCreator(client) || !isBudgetCapClientId(client.clientId)) return null;
  return <details className="rounded-md border bg-card px-2.5" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="min-h-9 cursor-pointer py-2 text-xs font-medium">จัดการ Auto Budget ของบัญชี</summary>
    {open && <div className="pb-2"><AutoBudgetStatusPanel clientId={client.clientId} userId={userId} campaignId={null} variant="campaign-form" /></div>}
  </details>;
}

const viewerBoostHelp = "https://ads.tiktok.com/resources/help/article/how-to-set-up-live-gmv-viewer-boost";

function ViewerBoostInfo({ row }: { row: Row }) {
  return <section className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-md border bg-card px-3 py-2" aria-label="Viewer Boost">
    <div className="min-w-0">
      <h3 className="text-sm font-semibold">Viewer Boost</h3>
      <p className="text-xs text-muted-foreground">{row.viewerBoostBudgetMinor == null ? "ยังไม่มีค่างบที่ยืนยันได้สำหรับแคมเปญนี้ · ไม่ใช่ 0 บาท" : `งบแยก: ${formatBudgetBaht(row.viewerBoostBudgetMinor)}`}</p>
    </div>
    <a href={viewerBoostHelp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 text-xs font-medium underline underline-offset-2">
      วิธีตั้งใน TikTok <ExternalLink className="size-3" aria-hidden />
    </a>
  </section>;
}

function CreateDraft({ current, onBack }: { current: Row | null; onBack: () => void }) {
  const [roi, setRoi] = useState("");
  const [budget, setBudget] = useState("");
  const [name, setName] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [setEndDate, setSetEndDate] = useState(false);
  const [notice, setNotice] = useState("");
  const [planAuto, setPlanAuto] = useState(false);
  const roiId = useId();
  const budgetId = useId();
  const autoId = useId();
  const autoHintId = useId();
  const proposedRoi = parseCampaignRoiTenths(roi);
  const proposedBudget = parseBudgetBaht(budget);
  const invalidEnd = setEndDate && (!start || !end || end <= start);
  async function copyDraft() {
    if (proposedRoi === null || proposedBudget === null || invalidEnd) return;
    try {
      await navigator.clipboard.writeText([name.trim() ? `Campaign Name: ${name.trim()}` : null,
        `LIVE ROI Target: ${proposedRoi / 10}×`, `Daily budget: ${formatBudgetBaht(proposedBudget)}`,
        start ? `Start date (เวลาไทย): ${start.replace("T", " ")}` : null,
        start ? setEndDate ? `End date (เวลาไทย): ${end.replace("T", " ")}` : "End date: ไม่กำหนด" : null,
        `Auto budget increase (แผน): ${planAuto ? "ตั้งใจเปิดหลังสร้างและ Sync" : "ปิด"}`,
      ].filter(Boolean).join("\n"));
      setNotice("คัดลอกแบบร่างแล้ว · ยังไม่ได้สร้างแคมเปญ");
    } catch { setNotice("คัดลอกอัตโนมัติไม่ได้ กรุณาคัดลอกจากช่องกรอก"); }
  }
  return <>
    <Back onBack={onBack} />
    <CreatorCampaignFormSection title="สร้างแคมเปญใหม่" tag="แบบร่าง">
      <p className="text-xs text-muted-foreground">เตรียมค่าได้ แต่ TikTok ยังไม่มี API ที่ยืนยันให้เว็บนี้สร้าง Creator LIVE GMV Max แบบไม่ผูก Shop ได้ จึงไม่มีการส่งคำสั่งหรือเปิดแคมเปญ</p>
      <p className="rounded-md bg-muted/55 px-2.5 py-1.5 text-xs">ROI จริงวันนี้ของแคมเปญปัจจุบัน: <strong>{current?.roi == null ? "—" : `${formatValue(current.roi, "ratio")}×`}</strong></p>
      <div className="grid min-w-0 grid-cols-2 gap-2">
        <div className="min-w-0">
          <label htmlFor={roiId} className="text-sm font-medium">LIVE ROI Target</label>
          <div className="relative mt-1"><Input id={roiId} type="text" className="h-11 pr-7 text-base sm:text-sm" inputMode="decimal" maxLength={5} value={roi} onChange={(event) => { setRoi(event.target.value); setNotice(""); }} />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">×</span></div>
        </div>
        <div className="min-w-0">
          <label htmlFor={budgetId} className="text-sm font-medium">Daily budget</label>
          <div className="relative mt-1"><Input id={budgetId} type="text" className="h-11 pr-11 text-base sm:text-sm" inputMode="decimal" maxLength={25} value={budget} onChange={(event) => { setBudget(event.target.value); setNotice(""); }} />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground">THB</span></div>
        </div>
      </div>
      <label className="block text-sm font-medium">Campaign Name <Input className="mt-1 h-11 text-base sm:text-sm" maxLength={128} value={name} onChange={(event) => { setName(event.target.value); setNotice(""); }} /></label>
      <div className="rounded-md border px-2.5 py-2">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <label htmlFor={autoId} className="text-sm font-medium">Auto budget increase <span className="text-xs font-normal text-muted-foreground">· แบบร่าง</span></label>
          <button id={autoId} type="button" role="switch" aria-checked={planAuto} aria-describedby={autoHintId}
            onClick={() => { setPlanAuto((checked) => !checked); setNotice(""); }}
            className="flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
            <AutomationSwitchTrack checked={planAuto} />
          </button>
        </div>
        <p id={autoHintId} className="text-xs text-muted-foreground">ใส่ไว้ในแบบร่างเท่านั้น ไม่เปิด Auto จริง · Daily Ceiling ของ Creator ตั้งได้ข้างปุ่มสร้าง</p>
      </div>
      <details className="rounded-md border px-2.5">
        <summary className="min-h-10 cursor-pointer py-2 text-sm font-medium">Schedule · เวลาไทย</summary>
        <div className="space-y-2 pb-2">
          <label className="block text-xs font-medium">Start date <Input type="datetime-local" value={start} onChange={(event) => { setStart(event.target.value); setNotice(""); }} className="mt-1 h-11 min-w-0 text-base sm:text-sm" /></label>
          <label className="flex min-h-9 items-center gap-2 text-xs"><input type="checkbox" checked={setEndDate} onChange={(event) => { setSetEndDate(event.target.checked); setNotice(""); }} className="size-4 accent-primary" />กำหนดวันสิ้นสุด</label>
          {setEndDate && <label className="block text-xs font-medium">End date <Input type="datetime-local" value={end} onChange={(event) => { setEnd(event.target.value); setNotice(""); }} className="mt-1 h-11 min-w-0 text-base sm:text-sm" /></label>}
          {invalidEnd && <p className="text-xs text-muted-foreground">เลือกวันเริ่มและวันสิ้นสุด โดยให้วันสิ้นสุดอยู่หลังวันเริ่ม</p>}
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="min-h-11" disabled={proposedRoi === null || proposedBudget === null || invalidEnd} onClick={() => void copyDraft()}>คัดลอกค่าที่กรอก</Button>
      </div>
      {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
    </CreatorCampaignFormSection>
  </>;
}

function Back({ onBack }: { onBack: () => void }) {
  return <Button type="button" variant="ghost" size="sm" className="min-h-10 px-2" onClick={onBack}><ArrowLeft className="size-4" aria-hidden />กลับไปรายการ</Button>;
}

export function CreatorAccountCampaigns({ layout, client, userId, now, onSync, onRefreshCampaign }: DialogProps) {
  const [screen, setScreen] = useState<Screen | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const previous=useRef<ScopedSnapshot>();
  const date = bangkokDay(now);
  const report = useQuery({
    queryKey: ["automation", "campaigns-today", userId, client.clientId, client.advertiserId, client.tiktokAccountId, date],
    queryFn: ({ signal }) => fetchAutomationCampaignsToday(client.clientId, signal),
    retry: false, staleTime: 60_000, refetchOnWindowFocus: false, gcTime: 120_000,
    refetchInterval: ({ state }) => state.error instanceof ApiError && [401, 403, 404].includes(state.error.status ?? 0) ? false : 60_000,
  });
  const denied = report.error instanceof ApiError && [401, 403, 404].includes(report.error.status ?? 0);
  const at=Math.max(now,report.dataUpdatedAt),binding=campaignDisplayBinding(client,userId,at);
  const display=mergeCampaignDisplay({client,userId,now:at,current:!denied&&report.data?{binding,data:report.data}:undefined,
    previous:!denied?previous.current:undefined,readFailed:report.isError});
  const {rows,writableRows,coverage,readOnlyCampaigns,snapshot}=display;
  if(report.isSuccess&&snapshot&&(snapshot.coverage==="complete"||!previous.current||previous.current.binding!==binding))previous.current={binding,data:snapshot};
  const visible = visibleCampaignBreakdown(rows, now);
  const selected = screen?.type === "edit" ? writableRows.find((row) => row.campaignId === screen.id) : undefined;
  const enabled = writableRows.filter((row) => !endedTodayRow(row, now));
  const current = enabled.length === 1 ? enabled[0]! : null;
  const accountName = client.tiktokUsername ? `@${client.tiktokUsername}` : client.displayName;
  const monitoringOnly = isMonitoringOnlyCreator(client);
  function open(next: Screen, source: HTMLElement) {
    if (monitoringOnly) return;
    if(next.type==="edit"&&!writableRows.some(row=>row.campaignId===next.id))return;
    if(next.type==="lifecycle"&&next.row.displayOnly)return;
    trigger.current = source;
    setScreen(next);
  }
  const close = () => setScreen(null);
  function refresh() {
    onRefreshCampaign();
  }

  return <>
    <CreatorOverviewExpansionRow layout={layout} anchor>
      <section aria-label={`แคมเปญของ ${accountName}`} className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="flex min-h-8 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0">
          <h3 className="whitespace-nowrap text-xs font-semibold">แคมเปญวันนี้</h3>
          <span className="whitespace-nowrap text-[11px] text-muted-foreground" title="รวมรายการเปิดอยู่และรายการที่มีกิจกรรมวันนี้">{visible.length} รายการ</span>
          <time dateTime={date} className="hidden whitespace-nowrap text-[10px] text-muted-foreground sm:inline">· {date}</time>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-start gap-1.5">
          <div className="flex shrink-0 items-center gap-0.5">
            {!monitoringOnly && <Button type="button" size="sm" variant="outline" className="h-8 gap-1 px-2" title="แบบร่างแคมเปญ"
              onClick={(event) => open({ type: "create" }, event.currentTarget)}><Plus className="size-3.5" aria-hidden /> <span className="sr-only sm:not-sr-only">แบบร่างแคมเปญ</span></Button>}
            <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="อัปเดตรายการแคมเปญ" title="อัปเดตรายการแคมเปญ"
              disabled={report.isFetching} onClick={refresh}><RefreshCw className={cn("size-3.5", report.isFetching && "animate-spin")} aria-hidden /></Button>
          </div>
          {!monitoringOnly && isBudgetCapClientId(client.clientId) && <div className="w-40 min-w-0 max-w-full sm:w-44 has-[button[aria-expanded=true]]:w-64 sm:has-[button[aria-expanded=true]]:w-64">
            <CreatorAccountCeiling clientId={client.clientId} userId={userId} displayName={accountName} />
          </div>}
        </div>
      </section>
    </CreatorOverviewExpansionRow>
    {client.campaignReviewRequired&&<CreatorOverviewExpansionRow layout={layout}><p role="status" className="text-xs text-warning">พบหลายแคมเปญ ให้ดูรายการรายแคมเปญด้านล่าง · ระบบไม่เลือกแคมเปญสำหรับ Auto เอง</p></CreatorOverviewExpansionRow>}
    {visible.length ? <CreatorCampaignBreakdownRows layout={layout} rows={rows} clientId={client.clientId} now={now} monitoringOnly={monitoringOnly}
      onEdit={(row, source) => open({ type: "edit", id: row.campaignId }, source)}
      onLifecycle={(row, action, source) => open({ type: "lifecycle", row, action }, source)} /> : <CreatorOverviewExpansionRow layout={layout}><p className="text-xs text-muted-foreground">
      {report.isFetching ? "กำลังอ่านแคมเปญ…" : coverage === "complete" ? "ไม่พบแคมเปญเปิดอยู่หรือมีกิจกรรมวันนี้" : "ยังอ่านรายการแคมเปญของวันนี้ไม่ครบ"}
    </p></CreatorOverviewExpansionRow>}
    {readOnlyCampaigns.length>0&&<CreatorOverviewExpansionRow layout={layout}>
      <section aria-label="แคมเปญ Creator ช่องอื่นใน Ad Account นี้" className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
        <h4 className="text-xs font-semibold">Creator ช่องอื่นใน Ad Account นี้ · อ่านอย่างเดียว</h4>
        <p className="text-[11px] text-muted-foreground">ไม่ใช่ช่อง Creator ที่ผูกไว้ · ไม่รวมในยอดของช่องนี้ และไม่มีสิทธิ์แก้งบหรือเปิด Auto จากรายการนี้</p>
        <ul className="space-y-1 text-xs">{readOnlyCampaigns.map(row=><li key={row.campaignId} className="break-words">
          <span className="font-medium">{row.campaignName}</span> · <span className="select-all font-mono">{row.campaignId}</span> · {row.operationStatus==="ENABLE"?"เปิดสวิตช์":row.operationStatus==="DISABLE"?"ปิดสวิตช์":"ลบแล้ว"}
        </li>)}</ul>
      </section>
    </CreatorOverviewExpansionRow>}
    <CreatorOverviewExpansionRow layout={layout}>
      <div className="space-y-1">
        <p className="text-[10px] leading-snug text-muted-foreground">
          {coverage === "complete" ? "รายงานรายแคมเปญ · เวลาไทย · ตัวเลขอาจมาช้า" : "ข้อมูลรายแคมเปญอาจยังไม่ครบ · รายการจากภาพรวมหรือรอบก่อนอ่านอย่างเดียว"}
          {monitoringOnly ? " · ติดตามเท่านั้น" : client.clientId !== PILOT_BUDGET_CLIENT_ID ? " · สวิตช์เปิด–ปิดแคมเปญยังใช้ไม่ได้ในบัญชีนี้" : enabled.length ? " · หากจะเปิดรายการเดิม ต้องปิดแคมเปญที่เปิดอยู่ก่อน" : ""}
          {visible.some((row) => row.viewerBoostBudgetMinor == null) && <> · Viewer Boost ที่เป็น — ยังไม่มีข้อมูลยืนยัน <a className="underline underline-offset-2" href={viewerBoostHelp} target="_blank" rel="noopener noreferrer">ดูวิธีตั้งใน TikTok</a></>}
        </p>
        {!monitoringOnly && client.clientId === PILOT_BUDGET_CLIENT_ID && hasPendingCampaignOperation(userId) && <Button type="button" variant="outline" size="sm" className="min-h-10" onClick={(event) => open({ type: "recovery" }, event.currentTarget)}>ตรวจผลคำสั่งที่ค้าง</Button>}
        {!monitoringOnly && !enabled.length && <OptionalAccountAuto client={client} userId={userId} />}
      </div>
    </CreatorOverviewExpansionRow>
    {!monitoringOnly && <Dialog open={screen !== null} onOpenChange={(active) => { if (!active) close(); }}>
      <DialogContent className="inset-x-0 bottom-0 top-auto flex max-h-[calc(100dvh-1rem)] max-w-none translate-x-0 translate-y-0 flex-col rounded-b-none rounded-t-xl p-0 [&>button]:grid [&>button]:size-10 [&>button]:place-items-center sm:left-1/2 sm:right-auto sm:top-1/2 sm:bottom-auto sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl"
        onCloseAutoFocus={(event) => { if (trigger.current?.isConnected) { event.preventDefault(); trigger.current.focus({ preventScroll: true }); } }}>
        <div className="flex min-h-0 flex-col">
          <header className="shrink-0 border-b px-4 py-3 pr-16 sm:px-5 sm:pr-16">
            <DialogTitle className="break-words text-lg font-semibold tracking-tight">
              {screen?.type === "edit" ? "แก้ไขแคมเปญ" : screen?.type === "create" ? "แบบร่างแคมเปญ" : "จัดการแคมเปญ"} · {accountName}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">LIVE GMV Max · {date} เวลาไทย</DialogDescription>
          </header>
          <div className="min-h-0 space-y-2.5 overflow-y-auto overscroll-contain bg-muted/25 p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-4">
            {screen?.type === "create" && <CreateDraft current={current} onBack={close} />}
            {screen?.type === "recovery" && client.clientId === PILOT_BUDGET_CLIENT_ID && <>
              <Back onBack={close} />
              <CampaignControlPanel layout="recovery" userId={userId} onVerified={refresh} />
            </>}
            {screen?.type === "edit" && selected && <>
              <CreatorCampaignEditPanel key={selected.campaignId} client={client} campaign={selected} actualRoi={selected.roi} userId={userId}
                now={now} onBack={close} onSync={onSync} onRefreshCampaign={refresh} />
              <ViewerBoostInfo row={selected} />
            </>}
            {screen?.type === "lifecycle" && <>
              <Back onBack={close} />
              <CreatorCampaignFormSection title={screen.row.campaignName} tag="เปลี่ยนสถานะ">
                <CampaignControlPanel key={`${screen.row.campaignId}:${screen.action}`} layout="lifecycle" userId={userId} selectedCampaignId={screen.row.campaignId}
                  lifecycleAction={screen.action} onVerified={refresh} />
              </CreatorCampaignFormSection>
            </>}
            {screen?.type === "edit" && !selected && <>
              <Back onBack={close} />
              <p role="status" className="rounded-lg border bg-card p-3 text-sm">ยังยืนยันข้อมูลของแคมเปญที่เลือกไม่ได้ กรุณากลับไปดูรายการล่าสุด</p>
            </>}
          </div>
        </div>
      </DialogContent>
    </Dialog>}
  </>;
}
