import type { AutomationClient } from "@/api/automation";
import { isAdditionalBudgetCapClientId, supportsAutoWaitingForLive, VERIFIED_ROOM_SPEND_TREND, type AutomationBudgetOperation, type AutomationBudgetPreparation, type AutomationBudgetStatus, type BudgetAutoStatus, type BudgetCapClientId, type BudgetCapInput, type BudgetCapResult, type BudgetCapStatus, type BudgetPrepareInput } from "@/api/automationBudget";
import { bangkokDay, isFreshAutomationClient } from "./automation";

export type BudgetDirection = "increase" | "decrease";
export type BudgetCapReview = BudgetCapInput & { currentCapMinor: number | null };
const MAX_CAP_AGE_MS = 45_000;
const MAX_CLIENT_AGE_MS = 90_000;
const MAX_CLOCK_SKEW_MS = 5_000;
const bahtNumber = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });

export const persistentAutoHoldText = new Map([
  ["CAMPAIGN_NOT_VISIBLE", "ยังไม่พบแคมเปญเดิม"],
  ["CAMPAIGN_CHANGED", "พบแคมเปญใหม่ แต่ Auto ยังผูกกับแคมเปญเดิม"],
  ["CAMPAIGN_FOLLOW_WAITING_OLD", "ยังยืนยันไม่ได้ว่าแคมเปญเดิมหยุดแล้ว"],
  ["CAMPAIGN_FOLLOW_AMBIGUOUS", "ยังยืนยันแคมเปญใหม่ที่เข้าเงื่อนไขเพียงรายการเดียวไม่ได้"],
  ["CAMPAIGN_FOLLOW_POLICY_PINNED", "สิทธิ์ปรับงบยังจำกัดเฉพาะแคมเปญเดิม"],
  ["CAMPAIGN_SETTINGS_CHANGED", "การตั้งค่าแคมเปญเปลี่ยนและยังยืนยันไม่ได้"],
  ["AUTO_BASELINE_REVIEW", "ยังยืนยันค่าตั้งต้นของรอบเดิมไม่ได้"],
  ["CAP_REACHED", "เพิ่มตามสูตรแล้วจะเกินเพดานงบ"],
  ["SCHEDULED_CAP_TOO_LOW", "เพดานปัจจุบันไม่พอสำหรับการเพิ่มงบ 20%"],
  ["CAMPAIGN_CAP_EXCEEDED", "งบตามสูตรจะเกินเพดานแคมเปญ"],
  ["CLIENT_DAILY_CAP_EXCEEDED", "ประมาณการรวมจะเกินเพดานรายวัน"],
  ["TARGET_UNAVAILABLE", "ยังคำนวณงบใหม่ที่ปลอดภัยตามเงื่อนไขไม่ได้"],
  ["SCHEDULED_TARGET_NOT_EXACT", "งบปัจจุบันคำนวณยอดเพิ่ม 20% ไม่ลงตัวในหน่วยสตางค์"],
  ["WRITE_LOCKED", "มีรายการปรับงบที่ยังต้องตรวจผล"],
  ["OUTCOME_UNKNOWN", "ยังยืนยันผลการปรับงบรอบก่อนไม่ได้"],
  ["LINE_NOT_READY", "ยังไม่พร้อมส่งแจ้งเตือนทาง LINE"],
  ["LEGACY_BUSY", "ระบบ Auto เดิมกำลังทำงานอยู่"],
  ["NATIVE_AUTO_CONFLICT", "พบว่า Auto Budget ของ TikTok เปิดอยู่หรือข้อมูลขัดกัน"],
  ["NATIVE_AUTO_UNVERIFIED", "ยังยืนยันไม่ได้ว่า Auto Budget ของ TikTok ปิดอยู่"],
  ["CONTEXT_UNAVAILABLE", "ยังอ่านข้อมูลแคมเปญหรือเพดานไม่ครบ"],
  ["CONTEXT_UNVERIFIED", "ยังยืนยันข้อมูลงบหรือยอดใช้ไม่ครบ"],
  ["POLICY_UNAVAILABLE", "ยังอ่านเพดานงบล่าสุดไม่ได้"],
  ["LIVE_ROOM_REPORT_STALE", "ข้อมูลห้อง LIVE จาก TikTok ยังไม่เป็นปัจจุบัน"],
  ["TARGET_BELOW_SPEND", "งบใหม่ตามสูตรยังไม่สูงกว่ายอดใช้ล่าสุด"],
  ["AUTO_DISABLED", "ระบบยังไม่เพิ่มงบ"],
]);

export const campaignFollowWaitingLabel = "เปิดอยู่ · กำลังตามแคมเปญใหม่";
export const campaignFollowMovedLabel = "เปิดอยู่ · ตามแคมเปญใหม่แล้ว";

export function isCampaignFollowProgressCode(data: BudgetAutoStatus, code: string): boolean {
  return data.continuousSession?.followCampaigns === true &&
    (code === "CAMPAIGN_CHANGED" || code === "CAMPAIGN_FOLLOW_WAITING" || code === "CAMPAIGN_FOLLOW_MOVED");
}

export function isPersistentAutoSession(data: BudgetAutoStatus): boolean {
  const session = data.continuousSession;
  return data.strategy === "continuous" && data.evidenceMode === VERIFIED_ROOM_SPEND_TREND
    && supportsAutoWaitingForLive(data.clientId) && session?.autoDetectLive === true
    && session.keepAutoAcrossRooms === true && session.status !== "STOPPED";
}

/** Only the server's persisted active intent and reported hold can mark Auto as paused. */
export function persistentAutoHoldReason(data: BudgetAutoStatus): string | null {
  const session = data.continuousSession;
  if (session?.status !== "ARMED" || !isPersistentAutoSession(data)) return null;
  if (data.mode !== "live") return "ระบบยังไม่เพิ่มงบ";
  for (const code of [...data.blockers, session.reason]) {
    if (!code || isCampaignFollowProgressCode(data, code)) continue;
    const reason = persistentAutoHoldText.get(code);
    if (reason) return reason;
    if (code === "LIVE_DELIVERY_UNVERIFIED" && session.waitingForLive !== true) return "ยังยืนยันห้อง LIVE เดิมไม่ได้";
  }
  return null;
}

/** A normal handoff is still ON. Never override a real hold or an in-flight/unknown write. */
export function persistentAutoFollowProgress(data: BudgetAutoStatus): "following" | "moved" | null {
  const session = data.continuousSession;
  if (session?.status !== "ARMED" || session.followCampaigns !== true || data.mode !== "live" ||
    (data.overviewState != null && data.overviewState !== "on") ||
    !isPersistentAutoSession(data) || persistentAutoHoldReason(data)) return null;
  const reasons = [...data.blockers, session.reason];
  if (data.campaignChange || reasons.includes("CAMPAIGN_CHANGED") || reasons.includes("CAMPAIGN_FOLLOW_WAITING")) return "following";
  return reasons.includes("CAMPAIGN_FOLLOW_MOVED") ? "moved" : null;
}

export function persistentAutoFollowLabel(data: BudgetAutoStatus): string | null {
  const progress = persistentAutoFollowProgress(data);
  return progress === "following" ? campaignFollowWaitingLabel : progress === "moved" ? campaignFollowMovedLabel : null;
}

export function formatBudgetBaht(minor: number): string {
  const amount = BigInt(minor);
  return `฿${bahtNumber.format(amount / 100n)}.${String(amount % 100n).padStart(2, "0")}`;
}

/** Avoid floating-point money and ambiguous notation (e.g. exponential or misplaced commas). */
export function parseBudgetBaht(value: string): number | null {
  const input = value.trim();
  if (input.length > 25 || !/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(input)) return null;
  const [whole = "0", fraction = ""] = input.replaceAll(",", "").split(".");
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return minor > 0n && minor <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(minor) : null;
}

export function freshBudgetCap(status: Pick<BudgetCapStatus, "cap"> | null, now: number): boolean {
  if (!status?.cap || !Number.isFinite(now)) return false;
  const readAt = Date.parse(status.cap.readAt);
  const age = now - readAt;
  return Number.isFinite(readAt) && age >= -MAX_CLOCK_SKEW_MS && age <= MAX_CAP_AGE_MS
    && bangkokDay(now) === bangkokDay(readAt);
}

/** Policy editing is independent of permission to send real TikTok budget commands. */
export function canEditBudgetCap(status: BudgetCapStatus | null, clientId: BudgetCapClientId, now: number): boolean {
  if (status?.clientId !== clientId || status.capEditAllowed !== true) return false;
  if (!status.cap) return isAdditionalBudgetCapClientId(clientId);
  return !status.cap.locked && status.cap.revision < Number.MAX_SAFE_INTEGER
    && status.cap.campaignCapMinor === status.cap.clientDailyCapMinor && freshBudgetCap(status, now);
}

export function canConfirmBudgetCap(review: BudgetCapReview, status: BudgetCapStatus | null, clientId: BudgetCapClientId, now: number): boolean {
  return canEditBudgetCap(status, clientId, now) && (status?.cap?.revision ?? 0) === review.expectedRevision
    && (status?.cap?.campaignCapMinor ?? null) === review.currentCapMinor
    && Number.isSafeInteger(review.capMinor) && review.capMinor > 0 && review.capMinor !== review.currentCapMinor;
}

export function budgetCapResultMatches(result: BudgetCapResult, input: BudgetCapInput): boolean {
  return result.revision === input.expectedRevision + 1 && result.capMinor === input.capMinor;
}

export function canPrepareBudget(status: AutomationBudgetStatus | null, client: AutomationClient | null, now: number): boolean {
  if (!status?.canPrepare || status.mode === "disabled" || !status.cap || status.cap.locked || !client?.campaign
    || client.clientId !== status.clientId || !isFreshAutomationClient(client, now) || !freshBudgetCap(status, now)
    || client.observedAt === null) return false;
  // The dashboard's display spend can lag or be unavailable. The budget API
  // independently validates exact same-day spend and cap before preparing and sending.
  const age = now - Date.parse(client.observedAt);
  return age >= -MAX_CLOCK_SKEW_MS && age <= MAX_CLIENT_AGE_MS;
}

export function validDirection(targetMinor: number, currentMinor: number, direction: BudgetDirection): boolean {
  return direction === "increase" ? targetMinor > currentMinor : targetMinor < currentMinor;
}

export function preparationMatchesRequest(
  preparation: AutomationBudgetPreparation,
  input: BudgetPrepareInput,
  status: AutomationBudgetStatus,
  now: number,
): boolean {
  return preparation.campaignId === input.expectedCampaignId
    && preparation.currentBudgetMinor === input.expectedBudgetMinor
    && preparation.targetBudgetMinor === input.targetBudgetMinor
    && preparation.mode === status.mode
    && preparation.cap.revision === status.cap?.revision
    && preparation.cap.campaignCapMinor === status.cap.campaignCapMinor
    && preparation.cap.clientDailyCapMinor === status.cap.clientDailyCapMinor
    && Date.parse(preparation.expiresAt) > now;
}

export function canConfirmBudget(
  preparation: AutomationBudgetPreparation,
  status: AutomationBudgetStatus | null,
  client: AutomationClient | null,
  now: number,
): boolean {
  return !!status && !!client?.campaign && canPrepareBudget(status, client, now)
    && preparationMatchesRequest(preparation, {
      expectedCampaignId: client.campaign.campaignId,
      expectedBudgetMinor: client.campaign.dailyBudgetMinor,
      targetBudgetMinor: preparation.targetBudgetMinor,
    }, status, now);
}

export function isTerminalBudgetResult(status: AutomationBudgetOperation["status"]): boolean {
  return status === "APPLIED_VERIFIED" || status === "SIMULATED" || status === "NOT_SENT" || status === "PROVIDER_REJECTED";
}

export function budgetResultMatches(
  result: AutomationBudgetOperation,
  operationId: string,
  expectedTarget: number | null,
  expectedMode: AutomationBudgetPreparation["mode"] | null,
): boolean {
  if (result.operationId !== operationId) return false;
  if (result.status === "APPLIED_VERIFIED") {
    return expectedMode !== "dry-run" && result.observedBudgetMinor !== null
      && (expectedTarget === null || result.observedBudgetMinor === expectedTarget);
  }
  return result.status !== "SIMULATED" || expectedMode !== "live";
}
