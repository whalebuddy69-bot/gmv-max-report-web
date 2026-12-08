import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import { AutomationDisclosureBody, AutomationDisclosureRow, AutomationSwitchTrack, automationDisclosureFrame } from "./AutomationDisclosure";
import { MyushopBudgetRecovery } from "./MyushopBudgetRecovery";
import { armBudgetAuto, armBudgetAutoContinuous, enableBudgetAutoCampaignFollow, fetchBudgetAutoOverviewStatus, fetchBudgetAutoStatus, requiresVerifiedRoomSpendTrendAuto,
  stopBudgetAuto, stopBudgetAutoContinuous, supportsAutoWaitingForLive, supportsContinuousAutoEvidence,
  LIVE_WAITING_FOR_SPEND, MYUSHOP_CAP_CLIENT_ID, VERIFIED_ROOM_SPEND_TREND, WAITING_FOR_LIVE,
  type BudgetAutoArmInput, type BudgetAutoSpendTrendArmInput, type BudgetAutoVerifiedContinuousArmInput, type BudgetAutoVerifiedRoomSpendTrendArmInput, type BudgetAutoStatus,
  type BudgetCapClientId } from "@/api/automationBudget";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BANGKOK, bangkokDay } from "@/lib/automation";
import { formatBudgetBaht, isCampaignFollowProgressCode, isPersistentAutoSession, persistentAutoFollowLabel, persistentAutoHoldReason, persistentAutoHoldText } from "@/lib/automationBudget";
import { BUDGET_READ_BACKOFF_MS, budgetReadAccessDenied, budgetReadLastTime, budgetReadPollInterval, budgetReadRateLimited, scopedBudgetDisplayRead } from "@/lib/automationBudgetRead";

const time = new Intl.DateTimeFormat("th-TH", { timeZone: BANGKOK, dateStyle: "medium", timeStyle: "short" });
const liveTime = new Intl.DateTimeFormat("th-TH", { timeZone: BANGKOK, calendar: "gregory", dateStyle: "medium", timeStyle: "medium" });
const blockers = new Map([
  ["NATIVE_AUTO_UNVERIFIED", "ยังยืนยันไม่ได้ว่า Auto Budget ของ TikTok ปิดอยู่"],
  ["NATIVE_AUTO_CONFLICT", "พักการเพิ่มงบ เพราะพบว่า Auto Budget ของ TikTok เปิดอยู่หรือข้อมูลขัดกัน"],
  ["SPEND_WATERMARK_MISSING", "รายงานไม่ระบุว่ายอดใช้เป็นข้อมูลถึงเวลาใด"],
  ["SPEND_UPDATE_PENDING", "รอยอดใช้จาก TikTok ที่ใหม่พอสำหรับตรวจเกณฑ์"],
  ["SPEND_TREND_PENDING", "รอให้ยอดใช้เพิ่มขึ้นจากรอบก่อนก่อนส่งคำสั่ง"],
  ["SPEND_TREND_UNAVAILABLE", "ยังอ่านยอดใช้ของแคมเปญเพื่อเทียบกับรอบก่อนไม่ได้"],
  ["LIVE_DELIVERY_UNVERIFIED", "ยังยืนยันไม่ได้ว่ากำลังไลฟ์และแคมเปญกำลังส่งโฆษณา"],
  ["LIVE_ROOM_REPORT_STALE", "TikTok ยังรายงานห้อง LIVE ที่เริ่มเกิน 24 ชั่วโมง ระบบยังยืนยันห้องปัจจุบันไม่ได้"],
  ["LIVE_ROOM_PREDATES_AUTO", "พบห้อง LIVE ที่เริ่มก่อนตั้งรอบนี้ หากต้องการใช้กับห้องปัจจุบัน ให้หยุดรอบรอแล้วเปิด Auto ใหม่เมื่อระบบยืนยันห้องนี้ได้"],
  ["LINE_NOT_READY", "ยังไม่พร้อมส่งแจ้งเตือนทาง LINE สำหรับ Creator นี้"],
  ["WRITE_LOCKED", "มีรายการปรับงบที่ยังต้องตรวจผลก่อนเริ่มรายการใหม่"],
  ["CONTEXT_UNAVAILABLE", "ยังอ่านข้อมูลแคมเปญหรือเพดานไม่ครบ"],
  ["CAMPAIGN_NOT_VISIBLE", "ไม่พบแคมเปญที่เปิดอยู่และยังไม่หมดเวลา"],
  ["SCHEDULED_CAP_TOO_LOW", "เพดานปัจจุบันไม่พอสำหรับการเพิ่มงบครั้งแรก 20%"],
  ["SCHEDULED_TARGET_NOT_EXACT", "งบปัจจุบันคำนวณยอดเพิ่ม 20% ไม่ลงตัวในหน่วยสตางค์"],
]);
const previews = new Map([
  ["WOULD_INCREASE", "ตามตัวเลขในรายงานเข้าเกณฑ์เพิ่มงบ"],
  [WAITING_FOR_LIVE, "พร้อมตั้ง Auto ให้รอ LIVE"],
  [LIVE_WAITING_FOR_SPEND, "ยืนยันห้อง LIVE แล้ว · รอยอดใช้"],
  ["CONTEXT_UNVERIFIED", "ยังยืนยันข้อมูลงบหรือยอดใช้ไม่ครบ"],
  ["POLICY_UNAVAILABLE", "ยังอ่านเพดานงบไม่ได้"],
  ["POLICY_LOCKED", "เพดานถูกล็อกระหว่างตรวจผลรายการเดิม"],
  ["BELOW_THRESHOLD", "ยอดใช้ในรายงานยังไม่ถึงเกณฑ์"],
  ["TARGET_NOT_EXACT", "ยังคำนวณยอดเพิ่ม 20% ที่ส่งได้อย่างแม่นยำไม่ได้"],
  ["TARGET_BELOW_SPEND", "งบตามสูตรไม่สูงกว่ายอดที่ใช้ไปแล้ว"],
  ["CAMPAIGN_CAP_EXCEEDED", "งบตามสูตรจะเกินเพดานแคมเปญ"],
  ["CLIENT_DAILY_CAP_EXCEEDED", "ประมาณการรวมจะเกินเพดานรายวัน"],
]);
// Waiting for LIVE or spending less than 80% does not, by itself, prevent arming.
const armBlockingPreviews = new Set([
  "CONTEXT_UNVERIFIED", "POLICY_UNAVAILABLE", "POLICY_LOCKED", "TARGET_NOT_EXACT", "TARGET_BELOW_SPEND",
  "CAMPAIGN_CAP_EXCEEDED", "CLIENT_DAILY_CAP_EXCEEDED",
]);
const modeLabels: Record<BudgetAutoStatus["mode"], string> = {
  disabled: "Auto ยังไม่เปิด", shadow: "ประเมินอย่างเดียว · ไม่เพิ่มงบ", live: "โหมดจริง · ทำงานเมื่อเปิดรอบและเข้าเกณฑ์",
};
const grantLabels = new Map([
  ["ARMED", "รอเข้าเกณฑ์"], ["RESERVED", "กำลังตรวจเงื่อนไขก่อนส่ง"], ["COMPLETED", "จบรอบแล้ว"],
  ["REVOKED", "หยุดแล้ว"], ["EXPIRED", "หมดเวลาแล้ว"], ["UNKNOWN", "ยังยืนยันผลไม่ได้"],
]);
const continuousLabels = {
  ARMED: "เปิดแล้ว · รอเข้าเกณฑ์",
  SENDING: "กำลังตรวจหรือส่งคำสั่ง",
  BLOCKED: "เปิดอยู่ · พักเพื่อตรวจข้อมูล",
  STOPPED: "หยุดแล้ว",
};
const continuousReasons = new Map([
  ["CAMPAIGN_ENDED", "ไม่พบแคมเปญที่เปิด Auto ไว้"],
  ["CAMPAIGN_CHANGED", "ไม่ใช่แคมเปญที่เปิด Auto ไว้"],
  ["CAMPAIGN_NOT_OBSERVED", "ไม่พบแคมเปญที่เปิด Auto ไว้"],
  ["CAMPAIGN_NOT_VISIBLE", "ยังไม่พบแคมเปญเดิม"],
  ["LIVE_ENDED", "ไลฟ์จบหรือเปลี่ยนห้อง"],
  ["BASELINE_CHANGED", "งบหรือการตั้งค่าแคมเปญเปลี่ยนจากที่ยืนยันไว้"],
  ["CAP_CHANGED", "เพดานงบเปลี่ยนจากที่ยืนยันไว้"],
  ["BELOW_THRESHOLD", "ยอดใช้ยังไม่ถึง 80% ของงบแคมเปญ"],
  ["CAP_REACHED", "เพิ่มตามสูตรแล้วจะเกินเพดานงบ"],
  ["TARGET_UNAVAILABLE", "ยังคำนวณงบใหม่ที่ปลอดภัยตามเงื่อนไขไม่ได้"],
  ["LEGACY_BUSY", "ระบบ Auto เดิมกำลังทำงานอยู่ จึงยังไม่เพิ่มงบ"],
  ["OPERATOR_STOPPED", "ผู้ใช้งานกดหยุด"],
  ["OWNER_STOPPED", "ผู้ใช้งานกดหยุด"],
  ["AUTHORITY_REVOKED", "บัญชีไม่มีสิทธิ์เปิด Auto ต่อแล้ว"],
  ["AUTO_DISABLED", "ระบบปิดการเพิ่มงบอัตโนมัติ"],
  ["OUTCOME_UNKNOWN", "ยังยืนยันผลการปรับงบรอบก่อนไม่ได้"],
  ["NOT_SENT", "หยุดก่อนส่งคำสั่งปรับงบ"],
]);
const continuousRule = "ไม่จำกัดจำนวนครั้ง แต่ไม่เกินเพดานงบ · คำนวณจากงบปัจจุบันใหม่ทุกครั้ง";
const continuousStopRule = "หยุดเมื่อไม่พบแคมเปญที่เปิด Auto ไว้ หรือ LIVE จบหรือเปลี่ยนห้อง · กดหยุดเองได้";
const persistentAutoRule = "Auto เปิดค้างเฉพาะแคมเปญนี้ข้ามห้อง LIVE และจะไม่ย้ายไปแคมเปญอื่น ใช้งบล่าสุดที่ TikTok ยืนยันโดยอัตโนมัติ · เพิ่ม 20% แล้วปัดขึ้นเป็นบาทเต็ม เมื่อเปลี่ยนงบ เพดาน หรือ ROI ที่ยืนยันได้ ระบบจะตรวจข้อมูลใหม่โดยไม่ต้องเปิด Auto ซ้ำ ถ้ายังไม่ถึงเวลาแคมเปญหรือไม่มีห้อง LIVE ระบบจะรอ หากตรวจความปลอดภัยไม่ผ่าน ระบบจะพักการเพิ่มงบโดยยังเปิดอยู่ คุณกดหยุดได้ทุกเมื่อ และระบบจะหยุดหากถูกถอนสิทธิ์";
const followingAutoRule = "Auto เปิดค้างระดับ Creator ระบบตามแคมเปญ LIVE GMV Max ใหม่ใน Ad Account เดิมให้อัตโนมัติ เมื่อยืนยันว่าแคมเปญเดิมหยุดแล้วและพบแคมเปญใหม่ที่เข้าเงื่อนไขเพียงรายการเดียว หากยังมีคำสั่งงบที่ไม่ทราบผล ระบบจะไม่ย้าย ก่อนเพิ่มงบจริง ระบบยังตรวจห้อง LIVE ยอดใช้ และเพดานงบตามเดิม คุณกดหยุดได้ทุกเมื่อ";
const followingAutoAttestation = "ยืนยันว่าปิด Auto Budget ของ TikTok สำหรับแคมเปญปัจจุบันแล้ว และจะปิดสำหรับแคมเปญใหม่ของ Creator นี้ด้วย โดยจะไม่มีคนหรือระบบอื่นแก้งบพร้อมกันทั้งสองกรณี";
const legacyRoomGuidance = "รอบเดิมยังใช้เงื่อนไขเดิม หากต้องการเปิดค้างสำหรับแคมเปญเดิม ให้หยุด Auto แล้วเปิดใหม่หนึ่งครั้ง";
const spendTrendRule = "เทียบยอดใช้จาก TikTok ทุก 1 นาที · เพิ่มได้เมื่อยอดใช้เพิ่มจากรอบก่อนเท่านั้น";
const spendTrendStopRule = "พักเมื่อยอดไม่เพิ่มหรืออ่านข้อมูลไม่ได้ · หยุดเมื่อไม่พบแคมเปญเดิม หรือกดหยุดเอง";
const spendTrendCaveat = "ยอดใช้ที่เพิ่มขึ้นเป็นสัญญาณแทนการยืนยัน LIVE และอาจมาจากข้อมูลที่รายงานล่าช้า";
const verifiedRoomSpendTrendRule = "ต้องยืนยันว่าเป็นห้อง LIVE เดิม และเห็นยอดใช้จาก TikTok เพิ่มขึ้นระหว่างการอ่านสองรอบก่อนส่งคำสั่ง";
const verifiedRoomWithRecoveryRule = "ระบบต้องยืนยันห้อง LIVE เดิมและตรวจยอดใช้ 2 รอบก่อนส่งคำสั่ง โดยปกติต้องเห็นยอดใช้เพิ่มขึ้น";
const exhaustedRecoveryRule = "หากยอดใช้แตะงบเต็มและห้องเดิมยัง LIVE จะเพิ่มได้แม้ยอดนิ่งหลังตรวจยืนยัน 2 รอบ ก่อนการเพิ่มครั้งแรก ถ้า TikTok ยืนยันว่างบแคมเปญหมดก็ใช้กฎนี้ได้เมื่อยอดใช้ถึง 80% หลังเพิ่มแล้วต้องใช้งบใหม่เต็มก่อนใช้กฎยอดนิ่งอีกครั้ง โดยไม่เกินเพดานงบ";
const legacyRecoveryGuidance = "รอบนี้ยังไม่อนุญาตให้เพิ่มงบเมื่อยอดนิ่ง หากต้องการใช้กฎงบเต็ม ให้หยุด Auto แล้วตรวจและยืนยันเปิดใหม่";
const verifiedRoomSpendTrendCaveat = "ยอดใช้ที่เพิ่มอาจมาจากรายงานล่าช้า · เวลาที่ระบบอ่านรายงานไม่ใช่เวลาที่ TikTok อัปเดตยอดใช้";
const waitingForLiveLabel = "เปิดแล้ว · รอ LIVE ใหม่";
const detectingLiveLabel = "เปิดแล้ว · กำลังตรวจหาห้อง LIVE";
const persistentWaitingLabel = "เปิดอยู่ · รอห้อง LIVE";
const persistentRecheckLabel = "เปิดอยู่ · กำลังตรวจข้อมูลล่าสุด";
const boundWaitingForSpendLabel = "ผูกห้อง LIVE แล้ว · รอยอดใช้";
const waitingForLiveRule = "เปิดรอได้โดยยังไม่เพิ่มงบ ระบบจะเพิ่มได้เมื่อยืนยันห้อง LIVE ของแคมเปญนี้ และยอดใช้เพิ่มขึ้นระหว่างการอ่านสองรอบตามเงื่อนไข";
const autoDetectLiveRule = "ถ้าพบห้อง LIVE ที่ยืนยันว่าตรงกับแคมเปญนี้ ระบบจะผูกกับห้องนั้น หากยังไม่พบจะตรวจทุก 1 นาที เมื่อห้องที่ผูกจบ Auto จะหยุด ไม่ย้ายไปห้องถัดไป";
const legacyLiveWaitGuidance = "รอบเดิมรอ LIVE ใหม่เท่านั้น หากต้องการให้ระบบตรวจหาห้องปัจจุบัน ให้หยุด Auto แล้วเปิดใหม่";
const numericId = /^[1-9]\d{5,30}$/;
const isNumericId = (value: string | null | undefined): value is string => typeof value === "string" && numericId.test(value);

type AutoAttestation = "nativeAutoOff" | "noConcurrentChanges";
type AutoDraft = { strategy: "one-shot"; input: Omit<BudgetAutoArmInput, AutoAttestation> }
  | { strategy: "continuous"; evidenceMode: "verified-live"; liveSessionStartedAt?: string; input: Omit<BudgetAutoVerifiedContinuousArmInput, AutoAttestation> }
  | { strategy: "continuous"; evidenceMode: typeof VERIFIED_ROOM_SPEND_TREND; liveSessionStartedAt?: string; input: Omit<BudgetAutoVerifiedRoomSpendTrendArmInput, AutoAttestation> }
  | { strategy: "continuous"; evidenceMode: "spend-trend"; input: BudgetAutoSpendTrendArmInput };

function isContinuous(data: BudgetAutoStatus): boolean {
  return data.strategy === "continuous" && supportsContinuousAutoEvidence(data.clientId, data.evidenceMode);
}

function usesSpendTrend(data: BudgetAutoStatus): boolean {
  return isContinuous(data) && data.evidenceMode === "spend-trend";
}

function usesVerifiedRoomSpendTrend(data: BudgetAutoStatus): boolean {
  return isContinuous(data) && data.evidenceMode === VERIFIED_ROOM_SPEND_TREND;
}

function isWaitingArmPreview(data: BudgetAutoStatus, preview: NonNullable<BudgetAutoStatus["preview"]>): boolean {
  return supportsAutoWaitingForLive(data.clientId) && isContinuous(data) && preview.waitingForLive === true
    && preview.status === WAITING_FOR_LIVE && preview.liveSessionId === null
    && (preview.spendMinor === null || preview.autoDetectLive === true);
}

function isRoomWaitingForSpend(data: BudgetAutoStatus, preview: BudgetAutoStatus["preview"]): boolean {
  return !!preview && usesVerifiedRoomSpendTrend(data) && preview.autoDetectLive === true && preview.status === LIVE_WAITING_FOR_SPEND
    && preview.waitingForLive !== true && isNumericId(preview.liveSessionId) && preview.spendMinor === null
    && typeof preview.liveSessionStartedAt === "string" && Number.isFinite(Date.parse(preview.liveSessionStartedAt));
}

function sessionIsWaitingForLive(data: BudgetAutoStatus): boolean {
  return supportsAutoWaitingForLive(data.clientId) && usesVerifiedRoomSpendTrend(data)
    && data.continuousSession?.status === "ARMED" && data.continuousSession.waitingForLive === true;
}

function waitingSessionLabel(data: BudgetAutoStatus) {
  return data.continuousSession?.keepAutoAcrossRooms === true ? persistentWaitingLabel
    : data.continuousSession?.autoDetectLive === true ? detectingLiveLabel : waitingForLiveLabel;
}

function persistentAutoIsRechecking(data: BudgetAutoStatus) {
  return isPersistentAutoSession(data) && data.continuousSession?.status === "ARMED" && data.continuousSession.reason === "SPEND_UPDATE_PENDING";
}

function autoReasonText(reason: string) {
  return continuousReasons.get(reason) ?? blockers.get(reason) ?? previews.get(reason) ?? persistentAutoHoldText.get(reason);
}

function boundSessionIsWaitingForSpend(data: BudgetAutoStatus, preview: BudgetAutoStatus["preview"]) {
  return data.continuousSession?.status === "ARMED" && data.continuousSession.autoDetectLive === true
    && data.continuousSession.waitingForLive !== true && isRoomWaitingForSpend(data, preview);
}

function liveStartTime(value: string | undefined) {
  return value && Number.isFinite(Date.parse(value)) ? `เริ่ม LIVE จริง ${liveTime.format(new Date(value))} (เวลาไทย)` : null;
}

function Value({ label, value }: { label: string; value: number | null }) {
  return <div className="min-w-0">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="tabular mt-0.5 break-words font-semibold">{value === null ? "–" : formatBudgetBaht(value)}</dd>
  </div>;
}

function RefreshAutoStatus({ refresh, refreshing, coolingDown = false }: { refresh: () => Promise<unknown>; refreshing: boolean; coolingDown?: boolean }) {
  return <Button type="button" variant="ghost" size="sm" className="min-h-10" disabled={refreshing || coolingDown} onClick={() => void refresh()}>
    {refreshing ? "กำลังอ่านสถานะ Auto…" : "ตรวจสถานะ Auto ล่าสุด"}
  </Button>;
}

function currentPreview(data: BudgetAutoStatus, campaignId: string | null, now: number, maxAge: number) {
  const readAt = data.preview ? Date.parse(data.preview.observedAt) : NaN;
  const age = now - readAt;
  return data.preview && campaignId === data.preview.campaignId && age >= -5_000 && age <= maxAge
    && bangkokDay(readAt) === bangkokDay(now) ? data.preview : null;
}

/** Account settings may resolve only a missing campaign from fresh, scoped detailed evidence. */
function resolveAutoCampaign(data: BudgetAutoStatus | null, clientId: BudgetCapClientId,
  campaignId: string | null, now: number, resolveCampaignFromStatus: boolean, maxAge: number): string | null {
  if (!resolveCampaignFromStatus || campaignId !== null) return campaignId;
  if (data?.clientId !== clientId || !data.preview || !isNumericId(data.preview.campaignId)) return null;
  return currentPreview(data,data.preview.campaignId,now,maxAge)?.campaignId ?? null;
}

export function resolveAutoPanelCampaign(data: BudgetAutoStatus | null, clientId: BudgetCapClientId,
  campaignId: string | null, now: number, resolveCampaignFromStatus = false): string | null {
  return resolveAutoCampaign(data, clientId, campaignId, now, resolveCampaignFromStatus, 45_000);
}

function LastAutoStatus({ data, readAt }: { data: BudgetAutoStatus; readAt: number }) {
  const session = data.continuousSession;
  const hold = persistentAutoHoldReason(data);
  const label = data.overviewState === "blocked" || session?.status === "BLOCKED" ? "พักการเพิ่มงบ"
    : hold ? `เปิดอยู่ · พัก: ${hold}`
      : data.overviewState === "pending" || session?.status === "SENDING" ? "กำลังตรวจสอบ"
        : persistentAutoFollowLabel(data) ?? (sessionIsWaitingForLive(data) ? waitingSessionLabel(data)
          : data.overviewState === "on" || session?.status === "ARMED" || data.grant?.status === "ARMED" ? "เปิด"
            : data.overviewState === "off" || session?.status === "STOPPED" || data.canArm === true ? "ปิด" : null);
  if (!label) return null;
  return <p className="mt-2 text-xs text-muted-foreground" data-auto-last-read>
    สถานะล่าสุดที่อ่านได้: {label} · {budgetReadLastTime(readAt)} · อ่านอย่างเดียว (ไม่ใช่สถานะปัจจุบัน)
  </p>;
}

function compactArmReadiness(data: BudgetAutoStatus, campaignId: string | null, now: number, blockAutoStart: boolean) {
  if (blockAutoStart) return { reason: "มีรายการงบค้าง", refresh: false };
  if (!campaignId) return { reason: "เปิดจากแคมเปญที่ยืนยันแล้ว", refresh: false };
  if (data.mode !== "live") return { reason: data.mode === "shadow" ? modeLabels.shadow : "ระบบยังไม่เปิดโหมดจริง", refresh: false };
  const exact = data.preview?.campaignId === campaignId;
  const fresh = currentPreview(data, campaignId, now, 45_000);
  if (data.preview !== null && !fresh) return { reason: exact ? "ข้อมูล Auto หมดอายุหรือเวลาไม่ตรง" : "ข้อมูล Auto ไม่ตรงกับแคมเปญนี้", refresh: true };
  const blocker = data.blockers.map(autoReasonText).find(Boolean);
  if (blocker) return { reason: blocker, refresh: data.blockers.includes("CONTEXT_UNAVAILABLE") };
  if (!fresh && data.canArm === true) return { reason: "ยังไม่มีข้อมูล Auto ของแคมเปญนี้", refresh: true };
  const verdict = fresh && armBlockingPreviews.has(fresh.status) ? previews.get(fresh.status) : undefined;
  if (!verdict && supportsAutoWaitingForLive(data.clientId) && fresh && !isPersistentArmPreview(data, fresh)
    && getAutoArmPreview(data, campaignId, now)) return { reason: "ยังไม่พร้อมเปิด Auto แบบคงสถานะสำหรับแคมเปญนี้", refresh: true };
  return { reason: verdict, refresh: false };
}

function isPersistentArmPreview(data: BudgetAutoStatus, preview: NonNullable<BudgetAutoStatus["preview"]>) {
  return usesVerifiedRoomSpendTrend(data) && preview.autoDetectLive === true && preview.keepAutoAcrossRooms === true;
}

/** The server's explicit capability is necessary, including when spend is below threshold. */
export function getAutoArmPreview(data: BudgetAutoStatus, campaignId: string | null, now: number, requirePersistent = false) {
  if (data.mode !== "live" || data.canArm !== true || data.blockers.length || data.campaignChange || data.grant !== null || data.canStop === true) return null;
  const continuous = isContinuous(data);
  if ((data.evidenceMode !== undefined || data.strategy === "continuous" || requiresVerifiedRoomSpendTrendAuto(data.clientId)) && !continuous) return null;
  if (data.continuousSession && (!continuous || data.continuousSession.status !== "STOPPED")) return null;
  const preview = currentPreview(data, campaignId, now, 45_000);
  if (!preview || !isNumericId(preview.campaignId)) return null;
  if (requirePersistent && !isPersistentArmPreview(data, preview)) return null;
  if (preview.followCampaigns === true && !isPersistentArmPreview(data, preview)) return null;
  if ((preview.allowExhaustedRecovery === true || preview.keepAutoAcrossRooms === true) && preview.autoDetectLive !== true) return null;
  if (preview.waitingForLive === true) return isWaitingArmPreview(data, preview) ? preview : null;
  if (preview.status === LIVE_WAITING_FOR_SPEND) return isRoomWaitingForSpend(data, preview) ? preview : null;
  if (preview.spendMinor === null || (preview.status !== "BELOW_THRESHOLD" && preview.status !== "WOULD_INCREASE")) return null;
  if (preview.autoDetectLive === true && (!usesVerifiedRoomSpendTrend(data) || !isNumericId(preview.liveSessionId))) return null;
  return !continuous || usesSpendTrend(data) || isNumericId(preview.liveSessionId) ? preview : null;
}

/** Build only the authorization shown in the fresh, exact campaign review. */
export function buildAutoArmDraft(data: BudgetAutoStatus, preview: NonNullable<BudgetAutoStatus["preview"]>, durationMinutes: number): AutoDraft | null {
  if (preview.followCampaigns === true && !isPersistentArmPreview(data, preview)) return null;
  const input = { expectedCampaignId: preview.campaignId, expectedBudgetMinor: preview.currentBudgetMinor,
    expectedPolicyRevision: preview.policyRevision };
  if (!isContinuous(data)) return { strategy: "one-shot", input: { ...input, durationMinutes } };
  const autoDetect = preview.autoDetectLive === true ? { autoDetectLive: true as const,
    ...(preview.allowExhaustedRecovery === true ? { allowExhaustedRecovery: true as const } : {}),
    ...(preview.keepAutoAcrossRooms === true ? { keepAutoAcrossRooms: true as const } : {}),
    ...(preview.followCampaigns === true ? { followCampaigns: true as const } : {}) } : {};
  if (isWaitingArmPreview(data, preview)) return { strategy: "continuous", evidenceMode: VERIFIED_ROOM_SPEND_TREND,
    input: { ...input, ...autoDetect, expectedLiveSessionId: null, evidenceMode: VERIFIED_ROOM_SPEND_TREND } };
  if (usesSpendTrend(data)) return { strategy: "continuous", evidenceMode: "spend-trend", input: { ...input, evidenceMode: "spend-trend" } };
  if (!isNumericId(preview.liveSessionId)) return null;
  const room = { expectedLiveSessionId: preview.liveSessionId };
  const liveSessionStartedAt = preview.liveSessionStartedAt;
  return usesVerifiedRoomSpendTrend(data) ? { strategy: "continuous", evidenceMode: VERIFIED_ROOM_SPEND_TREND, liveSessionStartedAt,
    input: { ...input, ...room, ...autoDetect, evidenceMode: VERIFIED_ROOM_SPEND_TREND } }
    : { strategy: "continuous", evidenceMode: "verified-live", liveSessionStartedAt, input: { ...input, ...room } };
}

/** A changed room or permission needs a new explicit review before sending anything. */
export function matchesAutoArmDraft(data: BudgetAutoStatus, latest: NonNullable<BudgetAutoStatus["preview"]>, draft: AutoDraft): boolean {
  if ((draft.strategy === "continuous") !== isContinuous(data) || latest.campaignId !== draft.input.expectedCampaignId
    || latest.currentBudgetMinor !== draft.input.expectedBudgetMinor || latest.policyRevision !== draft.input.expectedPolicyRevision) return false;
  if (draft.strategy !== "continuous") return true;
  const hybrid = draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND;
  if ((latest.allowExhaustedRecovery === true) !== (hybrid && draft.input.allowExhaustedRecovery === true)
    || (latest.keepAutoAcrossRooms === true) !== (hybrid && draft.input.keepAutoAcrossRooms === true)
    || (latest.followCampaigns === true) !== (hybrid && draft.input.followCampaigns === true)) return false;
  const waiting = isWaitingArmPreview(data, latest);
  const waitingDraft = hybrid && draft.input.expectedLiveSessionId === null;
  const sameDetection = (latest.autoDetectLive === true) === (hybrid && draft.input.autoDetectLive === true);
  if (waiting || waitingDraft) return waiting && waitingDraft && sameDetection;
  if (draft.evidenceMode === "spend-trend") return usesSpendTrend(data);
  return !usesSpendTrend(data) && hybrid === usesVerifiedRoomSpendTrend(data) && sameDetection
    && latest.liveSessionId === draft.input.expectedLiveSessionId && latest.liveSessionStartedAt === draft.liveSessionStartedAt;
}

/** A switch shows persisted authorization, never a draft, preview, or assumed successful write. */
export function autoFormSwitchState(data: BudgetAutoStatus, clientId: BudgetCapClientId): boolean | null {
  if (data.clientId !== clientId) return null;
  if (data.overviewState === "off") return false;
  const session = isContinuous(data) ? data.continuousSession : null;
  if (session) return session.status !== "STOPPED";
  if (data.grant) {
    if (data.grant.status === "ARMED" || data.grant.status === "RESERVED") return true;
    if (["COMPLETED", "REVOKED", "EXPIRED"].includes(data.grant.status)) return false;
    return null;
  }
  if (data.overviewState !== undefined) return null;
  return data.mode !== "live" || data.canArm === true ? false : null;
}

export function autoCampaignFollowSession(data: BudgetAutoStatus, clientId: BudgetCapClientId): string | null {
  const session = data.continuousSession;
  if (data.clientId !== clientId || data.canEnableCampaignFollow !== true || data.canStop !== true || data.canArm === true ||
    data.mode !== "live" || !usesVerifiedRoomSpendTrend(data) || session?.status !== "ARMED" ||
    session.autoDetectLive !== true || session.keepAutoAcrossRooms !== true || session.followCampaigns === true) return null;
  return session.sessionId;
}

/** A recent fetch does not prove that the underlying provider spend is current. */
export function AutoBudgetStatusBody({ data, campaignId, now }: {
  data: BudgetAutoStatus;
  campaignId: string | null;
  now: number;
}) {
  const preview = currentPreview(data, campaignId, now, 180_000);
  const reasons = [...new Set(data.blockers.filter((code) => !isCampaignFollowProgressCode(data, code))
    .map((code) => autoReasonText(code) ?? "มีเงื่อนไขความปลอดภัยที่ยังไม่ผ่าน"))];
  const continuous = isContinuous(data);
  const waitingPreview = preview !== null && isWaitingArmPreview(data, preview);
  const spendTrend = usesSpendTrend(data) && !waitingPreview;
  const verifiedRoomSpendTrend = usesVerifiedRoomSpendTrend(data) || waitingPreview;
  const session = continuous ? data.continuousSession : null;
  const activeSession = session && session.status !== "STOPPED" ? session : null;
  const recovery = activeSession ? activeSession.allowExhaustedRecovery === true : preview?.allowExhaustedRecovery === true;
  const persistent = activeSession ? activeSession.keepAutoAcrossRooms === true : preview?.keepAutoAcrossRooms === true;
  const following = activeSession ? activeSession.followCampaigns === true : preview?.followCampaigns === true;
  const canFollowExisting = autoCampaignFollowSession(data, data.clientId) !== null;
  const hold = persistentAutoHoldReason(data);
  const followLabel = persistentAutoFollowLabel(data);
  const waiting = data.mode === "live" && sessionIsWaitingForLive(data);
  const detectsWhileWaiting = waiting ? session?.autoDetectLive === true : preview?.autoDetectLive === true;
  const boundWaiting = data.mode === "live" && boundSessionIsWaitingForSpend(data, preview);
  const actualStart = preview ? liveStartTime(preview.liveSessionStartedAt) : null;
  const sessionReason = session?.reason && !isCampaignFollowProgressCode(data, session.reason) &&
      !(session.status === "STOPPED" && session.reason === "CAP_CHANGED")
    ? autoReasonText(session.reason) ?? "ระบบยังไม่ยืนยันเงื่อนไขให้เพิ่มงบ" : null;
  return <>
    <Badge variant="outline" className="mt-2 whitespace-normal">{continuous && data.mode === "live" ? "โหมดจริง · ทำงานเมื่อเปิด Auto และเข้าเกณฑ์" : modeLabels[data.mode]}</Badge>
    {activeSession?.followCampaigns === true && <Badge variant="outline" className="ml-2 mt-2 whitespace-normal">ตามแคมเปญใหม่ของ Creator</Badge>}
    {activeSession?.followCampaigns === true && activeSession.campaignId && <p className="mt-2 text-xs text-muted-foreground">
      แคมเปญที่ Auto ติดตาม: <code className="break-all">{activeSession.campaignId}</code>
      {activeSession.previousCampaignId && activeSession.campaignMovedAt && <> · ย้ายจาก <code className="break-all">{activeSession.previousCampaignId}</code> เมื่อ {time.format(new Date(activeSession.campaignMovedAt))} (เวลาไทย)</>}
    </p>}
    {data.campaignChange && <div role="status" className="mt-2 space-y-1 rounded-md border px-2.5 py-2 text-xs">
      <p className="font-medium">{following ? "พบแคมเปญใหม่สำหรับ Auto" : "พบแคมเปญใหม่ แต่ Auto ยังผูกกับแคมเปญเดิม"}</p>
      <p className="break-all">เดิม <code>{data.campaignChange.previousCampaignId}</code> → ใหม่ <code>{data.campaignChange.currentCampaignId}</code></p>
      {following ? <p>ระบบจะย้ายให้เองเมื่อผ่านเงื่อนไข ไม่ต้องปิดแล้วเปิด Auto ใหม่</p>
        : canFollowExisting ? <p>กด “ให้ Auto ตามแคมเปญใหม่” แล้วอ่านและยืนยันขอบเขตการทำงานระดับ Creator ได้โดยไม่ต้องหยุด Auto ก่อน</p>
          : <p>{data.canStop ? "กดหยุด Auto ของแคมเปญเดิมก่อน" : "ให้บัญชีที่เปิด Auto เดิมกดหยุดก่อน"} แล้วตรวจเงื่อนไขและยืนยันเปิด Auto ของแคมเปญใหม่แยกต่างหาก ระบบไม่ย้ายให้เอง</p>}
    </div>}
    {session && <p className="mt-2 text-xs text-muted-foreground">{session.status === "STOPPED" ? "รอบ Auto ก่อนหน้า" : "สถานะ Auto ต่อเนื่อง"}: {hold ? `เปิดอยู่ · พัก: ${hold}` : followLabel ?? (waiting ? waitingSessionLabel(data) : boundWaiting ? boundWaitingForSpendLabel : persistentAutoIsRechecking(data) ? persistentRecheckLabel : continuousLabels[session.status])} · เปิด Auto {time.format(new Date(session.startedAt))} (เวลาไทย){sessionReason && sessionReason !== hold ? ` · ${sessionReason}` : ""}</p>}
    {waiting && session?.autoDetectLive !== true && <p className="text-xs text-muted-foreground">{legacyLiveWaitGuidance}</p>}
    {waiting && detectsWhileWaiting && !persistent && !waitingPreview && <p className="text-xs text-muted-foreground">{autoDetectLiveRule}</p>}
    {data.grant && <p className="mt-2 text-xs text-muted-foreground">รอบ Auto: {grantLabels.get(data.grant.status) ?? "ดูสถานะจากระบบ"} · สิ้นสุดตามกำหนด {time.format(new Date(data.grant.expiresAt))} (เวลาไทย)</p>}
    {preview ? <div className="mt-3 space-y-2">
      <p className="text-xs font-medium">{waiting && preview.waitingForLive ? "รอหลักฐานยืนยันห้อง LIVE" : previews.get(preview.status) ?? "ยังสรุปผลประเมินไม่ได้"}</p>
      {waitingPreview && !persistent && <p className="text-xs text-muted-foreground">{detectsWhileWaiting ? autoDetectLiveRule : waitingForLiveRule}</p>}
      {actualStart && <p className="text-xs text-muted-foreground">{actualStart}</p>}
      <dl className="grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-3">
        <Value label="งบแคมเปญปัจจุบัน" value={preview.currentBudgetMinor} />
        <Value label="ยอดใช้จากรายงาน" value={preview.spendMinor} />
        <Value label="เกณฑ์ 80%" value={preview.thresholdMinor} />
        <Value label="งบใหม่ตามสูตร" value={preview.targetBudgetMinor} />
        <Value label="ประมาณการรวมหลังเพิ่ม" value={preview.projectedClientSpendMinor} />
      </dl>
      <p className="text-xs text-muted-foreground">อ่านรายงาน {time.format(new Date(preview.observedAt))} (เวลาไทย) · ไม่ใช่เวลาที่ TikTok อัปเดตยอดใช้</p>
    </div> : <p className="mt-2 text-xs text-muted-foreground">ยังไม่มีผลประเมินล่าสุดของแคมเปญนี้</p>}
    {reasons.length > 0 && <div className="mt-3 text-xs">
      <p className="font-medium">เหตุผลที่ยังไม่เพิ่มงบอัตโนมัติ</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
        {reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
    </div>}
    {continuous && <details className="mt-2 text-xs text-muted-foreground">
      <summary className="w-fit cursor-pointer py-1">หลักเกณฑ์และข้อจำกัดของ Auto ต่อเนื่อง</summary>
      <p className="mt-1">{continuousRule} · {persistent ? `${activeSession ? "" : "เมื่อคุณยืนยันเปิด: "}${following ? followingAutoRule : persistentAutoRule}` : spendTrend ? spendTrendStopRule : continuousStopRule}</p>
      {spendTrend && <p className="mt-1">{spendTrendRule} · {spendTrendCaveat}</p>}
      {verifiedRoomSpendTrend && <p className="mt-1">{recovery ? verifiedRoomWithRecoveryRule : verifiedRoomSpendTrendRule} · {verifiedRoomSpendTrendCaveat}</p>}
      {verifiedRoomSpendTrend && recovery && <p className="mt-1">{exhaustedRecoveryRule}</p>}
      {data.mode === "live" && activeSession?.status === "ARMED" && activeSession.autoDetectLive === true && !recovery &&
        <p className="mt-1">{legacyRecoveryGuidance}</p>}
      {data.mode === "live" && activeSession?.status === "ARMED" && !persistent && <p className="mt-1">{legacyRoomGuidance}</p>}
    </details>}
  </>;
}

export function AutoBudgetControls({ data, campaignId, clientId, dataUpdatedAt, refresh, refreshing = false, onChanged, variant = "panel", blockAutoStart = false,
  compactTitleId, compactDetailsId, onToggleCompactDetails, showCompactDetails = false, requirePersistentAuto = false }: {
  data: BudgetAutoStatus;
  campaignId: string | null;
  clientId: BudgetCapClientId;
  dataUpdatedAt: number;
  refresh: () => Promise<unknown>;
  refreshing?: boolean;
  onChanged?: () => void;
  variant?: "panel" | "campaign-form";
  blockAutoStart?: boolean;
  compactTitleId?: string;
  compactDetailsId?: string;
  onToggleCompactDetails?: () => void;
  showCompactDetails?: boolean;
  requirePersistentAuto?: boolean;
}) {
  const [duration, setDuration] = useState("30");
  const [draft, setDraft] = useState<AutoDraft | null>(null);
  const [nativeOff, setNativeOff] = useState(false);
  const [exclusive, setExclusive] = useState(false);
  const [pending, setPending] = useState<"arm" | "stop" | "follow" | null>(null);
  const [followReviewSession, setFollowReviewSession] = useState<string | null>(null);
  const [followAcknowledged, setFollowAcknowledged] = useState(false);
  const [notice, setNotice] = useState("");
  const [lastAttemptAt, setLastAttemptAt] = useState<number | null>(null);
  const busy = useRef(false);
  const durationId = useId();
  const recoveryConsentId = useId();
  const persistentConsentId = useId();
  const followConsentId = useId();
  const needsFreshRead = lastAttemptAt !== null && dataUpdatedAt <= lastAttemptAt;
  const now = Date.now();
  const compact = variant === "campaign-form";
  // Website switches must not create an older, shorter-lived round as a fallback.
  const requirePersistent = (compact || requirePersistentAuto) && supportsAutoWaitingForLive(clientId);
  const preview = data.clientId === clientId ? getAutoArmPreview(data, campaignId, now, requirePersistent) : null;
  const switchState = autoFormSwitchState(data, clientId);
  const continuous = isContinuous(data);
  const session = continuous ? data.continuousSession : null;
  const hold = persistentAutoHoldReason(data);
  const canStop = data.clientId === clientId && data.canStop === true;
  const stopSessionId = canStop && session && session.status !== "STOPPED" ? session.sessionId : null;
  const stopGrantId = canStop && data.grant && (data.grant.status === "ARMED" || data.grant.status === "RESERVED") ? data.grant.grantId : null;
  const stopId = stopSessionId ?? stopGrantId;
  const followSessionId = autoCampaignFollowSession(data, clientId);
  const followStatusFresh = () => {
    const age = Date.now() - dataUpdatedAt;
    return Number.isFinite(age) && age >= -5_000 && age <= 45_000;
  };
  const canReviewFollow = !!followSessionId && !blockAutoStart && !needsFreshRead && followStatusFresh() && pending === null && !refreshing;
  const followReviewCurrent = !!followReviewSession && followReviewSession === followSessionId;
  const readiness = compact && data.clientId === clientId && switchState !== true && !stopId
    ? compactArmReadiness(data, campaignId, now, blockAutoStart) : null;
  const switchLabel = switchState === null ? data.overviewState === "blocked" ? "พักเพื่อตรวจข้อมูล"
    : data.overviewState === undefined && campaignId && readiness?.reason ? "ยังเปิด Auto ไม่ได้" : "ยังยืนยันสถานะไม่ได้"
    : !switchState ? "ปิด" : session?.status === "BLOCKED" ? "เปิดอยู่ · พักเพื่อตรวจข้อมูล"
      : hold ? `เปิดอยู่ · พัก: ${hold}` : data.overviewState === "blocked" ? "เปิดอยู่ · พักเพื่อตรวจข้อมูล"
        : data.mode !== "live" ? "เปิดอยู่ · ระบบไม่เพิ่มงบ" : persistentAutoFollowLabel(data) ?? (sessionIsWaitingForLive(data) ? waitingSessionLabel(data)
          : boundSessionIsWaitingForSpend(data, currentPreview(data, campaignId, now, 180_000)) ? boundWaitingForSpendLabel
            : persistentAutoIsRechecking(data) ? persistentRecheckLabel : "เปิด");
  const durationMinutes = /^\d{2,3}$/.test(duration) ? Number(duration) : NaN;
  const durationValid = Number.isSafeInteger(durationMinutes) && durationMinutes >= 10 && durationMinutes <= 120;
  const spendTrendDraft = draft?.strategy === "continuous" && draft.evidenceMode === "spend-trend";
  const waitingDraft = draft?.strategy === "continuous" && draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND && draft.input.expectedLiveSessionId === null;
  const autoDetectDraft = draft?.strategy === "continuous" && draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND && draft.input.autoDetectLive === true;
  const recoveryDraft = draft?.strategy === "continuous" && draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND && draft.input.allowExhaustedRecovery === true;
  const persistentDraft = draft?.strategy === "continuous" && draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND && draft.input.keepAutoAcrossRooms === true;
  const followDraft = draft?.strategy === "continuous" && draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND && draft.input.followCampaigns === true;
  const consentDescription = [persistentDraft ? persistentConsentId : null, recoveryDraft ? recoveryConsentId : null].filter(Boolean).join(" ");
  const draftActualStart = draft?.strategy === "continuous" && draft.evidenceMode !== "spend-trend" ? liveStartTime(draft.liveSessionStartedAt) : null;
  const attestationComplete = spendTrendDraft || (nativeOff && exclusive);

  function matchesDraft() {
    const latest = data.clientId === clientId ? getAutoArmPreview(data, campaignId, Date.now(), requirePersistent) : null;
    return !blockAutoStart && latest !== null && draft !== null && matchesAutoArmDraft(data, latest, draft);
  }

  function review(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (blockAutoStart || busy.current || needsFreshRead || !preview || (!continuous && !durationValid)) return;
    setNotice("");
    setNativeOff(false);
    setExclusive(false);
    setDraft(buildAutoArmDraft(data, preview, durationMinutes));
  }

  async function confirm() {
    if (busy.current || needsFreshRead || !draft || !attestationComplete || !matchesDraft()) return;
    busy.current = true;
    setPending("arm");
    setNotice("");
    setLastAttemptAt(dataUpdatedAt);
    try {
      if (draft.strategy === "continuous") {
        const session = await armBudgetAutoContinuous(clientId, draft.evidenceMode === "spend-trend" ? draft.input
          : { ...draft.input, nativeAutoOff: true, noConcurrentChanges: true });
        setNotice(followDraft ? "บันทึกการเปิด Auto ระดับ Creator และตามแคมเปญใหม่แล้ว · ยังไม่ยืนยันว่าเพิ่มงบ"
          : persistentDraft ? "บันทึกการเปิด Auto ค้างสำหรับแคมเปญนี้แล้ว · ยังไม่ยืนยันว่าเพิ่มงบ"
          : waitingDraft ? autoDetectDraft ? "บันทึกการเปิด Auto แล้ว · รอตรวจสถานะห้อง LIVE · ยังไม่ยืนยันว่าเพิ่มงบ"
          : "บันทึกการเปิด Auto เพื่อรอ LIVE แล้ว · ยังไม่ยืนยันว่าเพิ่มงบ"
          : `บันทึกการเปิด Auto ต่อเนื่องแล้ว · เริ่ม ${time.format(new Date(session.startedAt))} (เวลาไทย) · ยังไม่ยืนยันว่าเพิ่มงบ`);
      } else {
        const grant = await armBudgetAuto(clientId, { ...draft.input, nativeAutoOff: true, noConcurrentChanges: true });
        setNotice(`บันทึกรอบ Auto แล้ว · สิ้นสุด ${time.format(new Date(grant.expiresAt))} (เวลาไทย) · ยังไม่ยืนยันว่าเพิ่มงบ`);
      }
      onChanged?.();
    } catch {
      setNotice("ยังยืนยันการเปิดรอบไม่ได้ กรุณาตรวจสถานะล่าสุดก่อนส่งคำสั่งใหม่");
    } finally {
      setDraft(null);
      setNativeOff(false);
      setExclusive(false);
      try { await refresh(); } catch { /* Do not retry a write if its result is unclear. */ }
      busy.current = false;
      setPending(null);
    }
  }

  async function stop() {
    if (busy.current || needsFreshRead || !stopId) return;
    busy.current = true;
    setPending("stop");
    setFollowReviewSession(null);
    setFollowAcknowledged(false);
    setNotice("");
    setLastAttemptAt(dataUpdatedAt);
    try {
      const result = stopSessionId ? await stopBudgetAutoContinuous(clientId, stopSessionId) : await stopBudgetAuto(clientId, stopId);
      setNotice(result.stopped
        ? `บันทึกการหยุด${stopSessionId ? " Auto ต่อเนื่อง" : "รอบ Auto"}แล้ว · คำสั่งที่ส่งไปก่อนหน้านี้อาจยังมีผล`
        : "ยังยืนยันการหยุดไม่ได้ กรุณาตรวจสถานะล่าสุดก่อนส่งคำสั่งใหม่");
      if (result.stopped) onChanged?.();
    } catch {
      setNotice("ยังยืนยันการหยุดไม่ได้ กรุณาตรวจสถานะล่าสุดก่อนส่งคำสั่งใหม่");
    } finally {
      try { await refresh(); } catch { /* The server is authoritative on the active grant. */ }
      busy.current = false;
      setPending(null);
    }
  }

  async function confirmFollow() {
    if (busy.current || !canReviewFollow || !followStatusFresh() || !followReviewCurrent || !followAcknowledged || !followSessionId) return;
    busy.current = true;
    setPending("follow");
    setNotice("");
    setLastAttemptAt(dataUpdatedAt);
    try {
      await enableBudgetAutoCampaignFollow(clientId, followSessionId);
      setNotice("บันทึกให้ Auto ตามแคมเปญใหม่แล้ว · ไม่ได้ส่งคำสั่งเพิ่มงบ");
      onChanged?.();
    } catch {
      setNotice("ยังยืนยันผลการตั้งค่าไม่ได้ กรุณาตรวจสถานะล่าสุดก่อนส่งคำสั่งใหม่");
    } finally {
      setFollowReviewSession(null);
      setFollowAcknowledged(false);
      try { await refresh(); } catch { /* Never retry a write from unclear state. */ }
      busy.current = false;
      setPending(null);
    }
  }

  if (!compact && !preview && !stopId && !draft && !notice && !pending && !followSessionId) return null;
  return <div className={compact ? "space-y-1.5 text-sm" : "mt-3 space-y-2 border-t border-border pt-3 text-sm"}>
    {compact && <>
      <AutomationDisclosureRow title="Auto budget increase" titleId={compactTitleId} layout="compact-auto-row"
        controlsId={compactDetailsId ?? `${durationId}-details`} expanded={showCompactDetails} onToggle={onToggleCompactDetails ?? (() => {})} status={pending
        ? <span role="status">{pending === "stop" ? "กำลังตรวจผลการหยุด…" : pending === "follow" ? "กำลังตั้งค่าให้ Auto ตามแคมเปญใหม่…" : "กำลังเปิด Auto…"}</span>
        : <span>{switchLabel}{readiness?.reason ? ` · ${readiness.reason}` : ""}</span>} trailingControl={
        switchState !== null ? <button type="button" role="switch" aria-checked={switchState} aria-label="Auto budget increase"
          disabled={pending !== null || needsFreshRead || (switchState ? !stopId : !!stopId || !preview || blockAutoStart || draft !== null || (!continuous && !durationValid))}
          onClick={() => { if (switchState) void stop(); else review(); }}
          className="flex size-11 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50">
          <AutomationSwitchTrack checked={switchState} />
        </button> : <span aria-hidden className="mx-1 h-5 w-9 rounded-full border border-dashed border-muted-foreground/50" />}
      />
      {switchState !== true && stopId && <Button type="button" variant="outline" className="min-h-10" disabled={pending !== null || needsFreshRead} onClick={() => void stop()}>หยุด Auto</Button>}
      {showCompactDetails && !draft && preview && !continuous && <label htmlFor={durationId} className="flex flex-wrap items-center gap-2 border-t pt-2 text-xs text-muted-foreground">
        ระยะเวลาเปิด Auto (10–120 นาที)
        <Input id={durationId} type="text" inputMode="numeric" maxLength={3} value={duration} onChange={(event) => setDuration(event.target.value)} className="w-20" disabled={pending !== null || needsFreshRead || blockAutoStart} />
      </label>}
    </>}
    {!compact && stopId && <Button type="button" variant="outline" className="min-h-10" disabled={pending !== null || needsFreshRead} onClick={() => void stop()}>
      {pending === "stop" ? "กำลังตรวจผลการหยุด…" : session?.followCampaigns === true ? "หยุด Auto ของ Creator"
        : data.campaignChange ? "หยุด Auto ของแคมเปญเดิม" : stopSessionId ? "หยุด Auto ต่อเนื่อง" : "หยุดรอบ Auto"}
    </Button>}
    {followSessionId && !followReviewCurrent && <Button type="button" variant="outline" className="min-h-10"
      disabled={!canReviewFollow || draft !== null} onClick={() => {
        if (busy.current || !canReviewFollow || !followStatusFresh()) return;
        setNotice("");
        setFollowAcknowledged(false);
        setFollowReviewSession(followSessionId);
      }}>ให้ Auto ตามแคมเปญใหม่</Button>}
    {followReviewCurrent && <div className="space-y-2 rounded-md border px-3 py-2 text-sm">
      <p className="font-medium">อนุญาตให้ Auto ตามแคมเปญใหม่ของ Creator นี้</p>
      <p id={followConsentId} className="text-xs text-muted-foreground">{followingAutoRule} · ใช้เงินจริงเมื่อเข้าเกณฑ์</p>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
        checked={followAcknowledged} disabled={!canReviewFollow} onChange={event => setFollowAcknowledged(event.target.checked)} />{followingAutoAttestation}</label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-10" aria-describedby={followConsentId} disabled={!canReviewFollow || !followAcknowledged}
          onClick={() => void confirmFollow()}>{pending === "follow" ? "กำลังบันทึก…" : "ยืนยันให้ Auto ตามแคมเปญใหม่"}</Button>
        <Button type="button" variant="outline" className="min-h-10" disabled={pending !== null} onClick={() => {
          setFollowReviewSession(null); setFollowAcknowledged(false);
        }}>ยกเลิก</Button>
      </div>
    </div>}
    {draft ? <div className="space-y-2">
      <p className="font-medium">{followDraft ? "เปิด Auto ค้างระดับ Creator และตามแคมเปญใหม่" : persistentDraft ? "เปิด Auto ค้างสำหรับแคมเปญนี้" : autoDetectDraft ? waitingDraft ? "เปิด Auto ให้ตรวจหาห้อง LIVE ของแคมเปญนี้" : "เปิด Auto สำหรับห้อง LIVE นี้"
        : waitingDraft ? "เปิด Auto ล่วงหน้าเพื่อรอ LIVE ของแคมเปญนี้"
        : draft.strategy === "continuous" ? "เปิด Auto ต่อเนื่องสำหรับแคมเปญนี้ทันที" : `เปิด Auto สำหรับแคมเปญนี้ทันที ${draft.input.durationMinutes} นาที`}</p>
      <p className="text-xs text-muted-foreground">ฐานงบ {formatBudgetBaht(draft.input.expectedBudgetMinor)} · {draft.strategy === "continuous" ? continuousRule : "เพิ่มได้สูงสุดหนึ่งครั้งเมื่อเข้าเกณฑ์"} · ใช้เงินจริง</p>
      {draft.strategy === "continuous" && (draft.evidenceMode === "spend-trend"
        ? <p className="text-xs text-muted-foreground">{spendTrendRule} · {spendTrendCaveat} · เริ่มได้แม้ไม่ทราบสถานะ Auto Budget ของ TikTok แต่จะพักหากพบว่ากำลังเปิดอยู่</p>
        : waitingDraft ? <p className="text-xs text-muted-foreground">{recoveryDraft ? verifiedRoomWithRecoveryRule : waitingForLiveRule}{!persistentDraft && ` · ${autoDetectDraft ? autoDetectLiveRule : continuousStopRule}`} · {verifiedRoomSpendTrendCaveat}</p>
        : <p className="text-xs text-muted-foreground">LIVE ID <span className="tabular break-all">{draft.input.expectedLiveSessionId}</span>{!persistentDraft && ` · ${continuousStopRule}`}
          {draft.evidenceMode === VERIFIED_ROOM_SPEND_TREND && ` · ${recoveryDraft ? verifiedRoomWithRecoveryRule : verifiedRoomSpendTrendRule} · ${verifiedRoomSpendTrendCaveat}`}</p>)}
      {persistentDraft && <p id={persistentConsentId} className="text-xs font-medium">{followDraft ? followingAutoRule : persistentAutoRule}</p>}
      {recoveryDraft && <p id={recoveryConsentId} className="text-xs font-medium">{exhaustedRecoveryRule}</p>}
      {draftActualStart && <p className="text-xs text-muted-foreground">{draftActualStart}</p>}
      {!matchesDraft() && <p role="status" className="text-xs text-muted-foreground">{draft.strategy === "continuous" && draft.evidenceMode !== "spend-trend" ? "ข้อมูลแคมเปญ ห้อง LIVE งบ เพดาน หรือสิทธิ์เปลี่ยนแล้ว กรุณาเริ่มตรวจใหม่" : "ข้อมูลแคมเปญ งบ เพดาน หรือสิทธิ์เปลี่ยนแล้ว กรุณาเริ่มตรวจใหม่"}</p>}
      {!spendTrendDraft && <>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={nativeOff} disabled={pending !== null || !matchesDraft()} onChange={(event) => setNativeOff(event.target.checked)} />{followDraft ? "ปิด Auto Budget ของ TikTok แล้ว และจะปิดสำหรับแคมเปญใหม่ของ Creator นี้ด้วย" : "ปิด Auto Budget ของ TikTok แล้ว"}</label>
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" checked={exclusive} disabled={pending !== null || !matchesDraft()} onChange={(event) => setExclusive(event.target.checked)} />{followDraft ? "จะไม่มีคนหรือระบบอื่นแก้งบพร้อมกัน ทั้งแคมเปญปัจจุบันและแคมเปญใหม่ของ Creator นี้" : "ไม่มีคนหรือระบบอื่นแก้งบพร้อมกันในช่วงนี้"}</label>
      </>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-10" aria-describedby={consentDescription || undefined}
          disabled={!matchesDraft() || !attestationComplete || pending !== null || needsFreshRead} onClick={() => void confirm()}>{pending === "arm" ? "กำลังเปิด Auto…" : followDraft ? "ยืนยันเปิด Auto ตามแคมเปญใหม่ · ใช้เงินจริง" : persistentDraft ? "ยืนยันเปิด Auto ค้าง · ใช้เงินจริง" : autoDetectDraft ? waitingDraft ? "ยืนยันเปิด Auto ให้ตรวจหา LIVE" : "ยืนยันเปิด Auto สำหรับห้องนี้" : waitingDraft ? "ยืนยันเปิด Auto รอ LIVE" : draft.strategy === "continuous" ? "ยืนยันเปิด Auto ต่อเนื่อง ใช้เงินจริง" : "ยืนยันเปิด Auto ใช้เงินจริง"}</Button>
        <Button type="button" variant="outline" className="min-h-10" disabled={pending !== null} onClick={() => setDraft(null)}>ยกเลิก</Button>
      </div>
    </div> : !compact && preview && <form className="space-y-2" onSubmit={review}>
      {!continuous && <label htmlFor={durationId} className="block font-medium">ระยะเวลาเปิด Auto (10–120 นาที)</label>}
      <div className="flex flex-wrap items-center gap-2">
        {!continuous && <Input id={durationId} type="text" inputMode="numeric" maxLength={3} value={duration} onChange={(event) => setDuration(event.target.value)} className="w-24" disabled={pending !== null || needsFreshRead} />}
        <Button type="submit" variant="outline" className="min-h-10" disabled={(!continuous && !durationValid) || pending !== null || needsFreshRead || blockAutoStart}>ตรวจเงื่อนไขก่อนเปิด Auto{continuous ? " ต่อเนื่อง" : ""}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{continuous ? "เริ่มทันทีหลังยืนยัน · ไม่ต้องตั้งระยะเวลา" : "เริ่มทันทีหลังยืนยัน ไม่ใช่การตั้งเวลาเริ่มล่วงหน้า"}</p>
    </form>}
    {notice && <p role="status" className="text-xs text-muted-foreground">{notice}</p>}
    {(needsFreshRead || readiness?.refresh || (followSessionId && !followStatusFresh())) && pending === null && <RefreshAutoStatus refresh={refresh} refreshing={refreshing} />}
  </div>;
}

/** Invalidate display-only summaries and any previous detailed key after a confirmed change. */
export function invalidateOtherAutoBudgetViews(queryClient: QueryClient, userId: number, clientId: BudgetCapClientId, campaignId: string | null) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ["automation", "budget-auto-overview", userId, clientId], exact: true }),
    queryClient.invalidateQueries({ queryKey: ["automation", "budget-auto-status", userId, clientId],
      predicate: (candidate) => candidate.queryKey[4] !== campaignId }),
  ]);
}

/** Mounted only for the expanded, scoped Creator row; server capabilities govern all controls. */
export function AutoBudgetStatusPanel({ clientId, userId, campaignId, variant = "panel", blockAutoStart = false, extraDetails,
  resolveCampaignFromStatus = false, onChanged }: {
  clientId: BudgetCapClientId;
  userId: number;
  campaignId: string | null;
  variant?: "panel" | "campaign-form";
  blockAutoStart?: boolean;
  extraDetails?: ReactNode;
  resolveCampaignFromStatus?: boolean;
  onChanged?: () => void;
}) {
  const titleId = useId();
  const detailsId = useId();
  const [showDetails, setShowDetails] = useState(false);
  const queryClient = useQueryClient();
  const compact = variant === "campaign-form";
  // The scoped ledger summary already exposes a verified Stop action. Do not
  // ask TikTok for arming facts merely because the Edit form was opened.
  const readCompactSummary = compact && campaignId === null && !resolveCampaignFromStatus;
  const query = useQuery({
    queryKey: readCompactSummary ? ["automation", "budget-auto-overview", userId, clientId] : ["automation", "budget-auto-status", userId, clientId, campaignId],
    queryFn: ({ signal }) => readCompactSummary ? fetchBudgetAutoOverviewStatus(clientId, signal) : fetchBudgetAutoStatus(clientId, signal),
    retry: false,
    retryOnMount: false,
    gcTime: 0,
    staleTime: 30_000,
    refetchOnWindowFocus: (state) => !state.state.error,
    refetchOnReconnect: (state) => !state.state.error,
    refetchInterval: (state) => budgetReadPollInterval(state.state.error,
      !readCompactSummary && (state.state.data?.canArm === true || state.state.data?.canStop === true)),
    refetchIntervalInBackground: false,
  });
  const now = Date.now();
  const data = query.isSuccess && query.data.clientId === clientId ? query.data : null;
  const cached = scopedBudgetDisplayRead(query, clientId, now);
  const lastReadAt = cached.issue?.lastReadAt;
  const lastStatus = cached.data && lastReadAt != null ? <LastAutoStatus data={cached.data} readAt={lastReadAt} /> : null;
  const coolingDown = budgetReadRateLimited(query.error) && now - query.errorUpdatedAt < BUDGET_READ_BACKOFF_MS;
  const refresh = <RefreshAutoStatus refresh={query.refetch} refreshing={query.isFetching} coolingDown={coolingDown} />;
  const effectiveCampaignId = resolveAutoPanelCampaign(data,clientId,campaignId,now,resolveCampaignFromStatus);
  const displayCampaignId = resolveAutoCampaign(data,clientId,campaignId,now,resolveCampaignFromStatus,180_000);
  const pendingText = query.isPending ? "กำลังตรวจสถานะ Auto…" : `ยังอ่านสถานะ Auto ไม่ได้${cached.issue ? ` · ${cached.issue.message}` : ""}`;
  const summarySession = readCompactSummary && query.isSuccess ? query.data.continuousSession : null;
  const toggleDetails = () => setShowDetails((open) => !open);
  const offerMyushopRecovery = clientId === MYUSHOP_CAP_CLIENT_ID && (compact || resolveCampaignFromStatus) &&
    !budgetReadAccessDenied(query.error);
  const hasUnresolvedBudget = data?.overviewState === "blocked" || data?.continuousSession?.status === "BLOCKED" ||
    data?.continuousSession?.reason === "OUTCOME_UNKNOWN" || data?.blockers.includes("WRITE_LOCKED") ||
    data?.preview?.status === "POLICY_LOCKED";
  const controls = data && <AutoBudgetControls key={`${userId}:${clientId}:${effectiveCampaignId ?? "none"}`} data={data} clientId={clientId}
    campaignId={effectiveCampaignId} dataUpdatedAt={query.dataUpdatedAt} refresh={query.refetch} refreshing={query.isFetching} variant={variant} blockAutoStart={blockAutoStart}
    requirePersistentAuto={resolveCampaignFromStatus}
    compactTitleId={titleId} compactDetailsId={detailsId} onToggleCompactDetails={toggleDetails} showCompactDetails={showDetails}
    onChanged={() => {
      // In summary mode the current query and overview are the same; the control's immediate refresh is enough.
      if (!readCompactSummary) void invalidateOtherAutoBudgetViews(queryClient, userId, clientId, campaignId);
      onChanged?.();
    }} />;
  if (compact) return <section className={automationDisclosureFrame} aria-labelledby={titleId}>
    {controls || <AutomationDisclosureRow title="Auto budget increase" titleId={titleId} layout="compact-auto-row"
      status={<span role="status">{pendingText}</span>} controlsId={detailsId} expanded={showDetails} onToggle={toggleDetails} />}
    {lastStatus}
    {query.isError && refresh}
    {offerMyushopRecovery && hasUnresolvedBudget && !showDetails && <Button type="button" variant="ghost" size="sm"
      className="mb-1 min-h-9 px-1.5 text-xs" aria-controls={detailsId} onClick={() => setShowDetails(true)}>ตรวจรายการปรับงบเดิม</Button>}
    <AutomationDisclosureBody id={detailsId} expanded={showDetails} className="space-y-1.5 text-xs text-muted-foreground">
        <p>ใช้ถึง 80% → เพิ่มงบ 20% เมื่อผ่านเพดานและเงื่อนไขความปลอดภัย</p>
        <p>ยอดใช้จากรายงานอาจล่าช้า และไม่ได้ยืนยันว่ากำลังไลฟ์อยู่</p>
        {blockAutoStart && <p>จัดการรายการงบหรือเพดานที่ค้างก่อนเปิด Auto</p>}
        {readCompactSummary ? summarySession?.status === "ARMED" && summarySession.keepAutoAcrossRooms === true
          ? <><p>{summarySession.followCampaigns === true ? followingAutoRule : persistentAutoRule}</p>{data && summarySession.reason &&
            !isCampaignFollowProgressCode(data, summarySession.reason) && <p>{autoReasonText(summarySession.reason) ?? "ระบบยังไม่ยืนยันเงื่อนไขให้เพิ่มงบ"}</p>}</>
          : summarySession?.status === "ARMED"
            ? <>{query.isSuccess && sessionIsWaitingForLive(query.data) && <p>{summarySession.autoDetectLive === true ? autoDetectLiveRule : legacyLiveWaitGuidance}</p>}
              <p>{legacyRoomGuidance}</p></>
            : <p>เปิด Auto ได้จากหน้าแก้ไขของแคมเปญที่เปิดอยู่และยังไม่หมดเวลา เปิดรอก่อนเริ่ม LIVE ได้</p>
          : data && <AutoBudgetStatusBody data={data} campaignId={displayCampaignId} now={now} />}
        {offerMyushopRecovery && <MyushopBudgetRecovery userId={userId} />}
        {extraDetails}
    </AutomationDisclosureBody>
  </section>;

  return <section className="mt-3 min-w-0 rounded-lg border border-border bg-card p-3.5 sm:p-4" aria-labelledby={titleId}>
    <h3 id={titleId} className="flex items-center gap-2 text-base font-semibold"><Activity className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />{resolveCampaignFromStatus ? "Auto Budget Increase" : "เพิ่มงบอัตโนมัติ"}</h3>
    <p className="mt-1 text-sm text-muted-foreground">ใช้ถึง 80% → เพิ่มงบ 20% เมื่อผ่านเพดานและเงื่อนไขความปลอดภัย</p>
    <p className="mt-1 text-xs text-muted-foreground">ยอดใช้จากรายงาน TikTok อาจล่าช้า และการอ่านรายงานสำเร็จไม่ยืนยันว่ากำลังไลฟ์อยู่</p>
    {data
      ? <>
        <AutoBudgetStatusBody data={data} campaignId={displayCampaignId} now={now} />
        {controls}
        {resolveCampaignFromStatus && effectiveCampaignId === null && refresh}
      </>
      : <><p role="status" className="mt-2 text-xs text-muted-foreground">{pendingText}</p>
        {lastStatus}
        {(query.isError || (resolveCampaignFromStatus && !query.isPending)) && refresh}</>}
    {offerMyushopRecovery && <MyushopBudgetRecovery userId={userId} />}
  </section>;
}
