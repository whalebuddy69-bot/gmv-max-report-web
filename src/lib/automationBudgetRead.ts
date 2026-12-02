import { ApiError } from "@/api/client";
import { BANGKOK } from "./automation";

export const BUDGET_READ_BACKOFF_MS = 60_000;
const MAX_LAST_READ_AGE_MS = 180_000;
const time = new Intl.DateTimeFormat("th-TH", { timeZone: BANGKOK, dateStyle: "short", timeStyle: "medium" });

export function budgetReadAccessDenied(error: unknown) {
  return error instanceof ApiError && [401, 403, 404].includes(error.status ?? 0);
}

export function budgetReadRateLimited(error: unknown) {
  return error instanceof ApiError && (error.status === 429 || error.code === "BUDGET_RATE_LIMITED");
}

export function budgetReadFailureText(error: unknown) {
  if (!(error instanceof ApiError)) return "ยังยืนยันผลการอ่านจากระบบไม่ได้";
  if (budgetReadRateLimited(error)) return "มีคำขอตรวจสถานะพร้อมกันมากเกินไป · ระบบจะลองใหม่หลังอย่างน้อย 1 นาที";
  if (error.status === 401) return "กรุณาเข้าสู่ระบบอีกครั้ง";
  if (error.status === 403) return "บัญชีนี้ไม่ได้รับสิทธิ์ตรวจสถานะ";
  if (error.status === 404) return "บริการสำหรับบัญชีนี้ยังไม่พร้อม";
  if (error.code === "TIMEOUT") return "หมดเวลารอคำตอบจากเซิร์ฟเวอร์";
  if (error.code === "SCHEMA_MISMATCH") return "ข้อมูลที่ได้รับไม่ผ่านการตรวจสอบ";
  if (error.code === "SERVICE_UNREACHABLE" || (error.status !== null && error.status >= 500)) {
    return "ติดต่อบริการตรวจสถานะไม่ได้ชั่วคราว";
  }
  return "ยังยืนยันผลการอ่านจากระบบไม่ได้";
}

function budgetReadFailureLabel(error: unknown) {
  if (budgetReadRateLimited(error)) return "เกินโควตารอบอ่าน";
  if (budgetReadAccessDenied(error)) return error instanceof ApiError && error.status === 404 ? "ไม่พร้อม" : "ต้องตรวจสิทธิ์";
  return "อ่านไม่สำเร็จ";
}

type ScopedBudgetRead<T> = {
  data: T | undefined;
  error: unknown;
  dataUpdatedAt: number;
};
export type BudgetReadIssue = { message: string; label: string; lastReadAt: number | null };

/** A recent successful response can describe what was seen, never authorize a command. */
export function scopedBudgetDisplayRead<T extends { clientId: string }>(
  result: ScopedBudgetRead<T> | undefined, clientId: string, now: number,
): { data: T | undefined; issue?: BudgetReadIssue } {
  const data = result?.data?.clientId === clientId ? result?.data : undefined;
  if (!result?.error) return { data };
  const error = result.error;
  const retryable = error instanceof ApiError && !budgetReadAccessDenied(error) &&
    (budgetReadRateLimited(error) || error.code === "TIMEOUT" || error.code === "SERVICE_UNREACHABLE" ||
      (error.status !== null && error.status >= 500));
  const age = now - result.dataUpdatedAt;
  const visible = retryable && data && result.dataUpdatedAt > 0 && Number.isFinite(age) && age >= 0 && age <= MAX_LAST_READ_AGE_MS;
  return { data: visible ? data : undefined, issue: {
    message: budgetReadFailureText(error), label: budgetReadFailureLabel(error), lastReadAt: visible ? result.dataUpdatedAt : null,
  } };
}

export function budgetReadLastTime(lastReadAt: number) {
  return `${time.format(lastReadAt)} (เวลาไทย)`;
}

/** An error always outranks cached eligibility and suppresses fast polling. */
export function budgetReadPollInterval(error: unknown, fast = false): number | false {
  if (budgetReadAccessDenied(error)) return false;
  return !error && fast ? 20_000 : BUDGET_READ_BACKOFF_MS;
}
