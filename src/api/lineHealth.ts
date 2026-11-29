import { z } from "zod";
import { http, request } from "./client";

const instant = z.string().datetime({ offset: true }).refine(value => Number.isFinite(Date.parse(value)), "เวลาสถานะไม่ถูกต้อง");
const count = z.number().int().safe().nonnegative();
const errorCode = z.enum(["LINE_AUTH_ERROR", "LINE_PERMISSION_ERROR", "LINE_RATE_LIMITED", "LINE_MONTHLY_QUOTA",
  "LINE_TRANSPORT_ERROR", "LINE_RESPONSE_UNAVAILABLE", "LINE_REQUEST_REJECTED", "LINE_PROVIDER_UNAVAILABLE",
  "LINE_PROTOCOL_ERROR", "LINE_QUOTA_UNAVAILABLE", "LINE_WORKER_UNAVAILABLE", "LINE_RECIPIENT_UNAVAILABLE"]).nullable();
const baseIds = ["punpan_020", "srihiw", "nnshop5719", "ashopbytheta", "myushop4", "bubpa_shop189", "koolkool888", "boomkan", "luckyandrich59"] as const;
const ids = [...baseIds, "allmars77"] as const;
export const lineHealthSchema = z.object({
  schemaVersion: z.literal(1), checkedAt: instant,
  quota: z.object({ state: z.enum(["AVAILABLE", "EXHAUSTED", "UNAVAILABLE", "UNLIMITED"]),
    limit: count.nullable(), used: count.nullable(), checkedAt: instant.nullable(), errorCode }).strict(),
  worker: z.object({ lastStartedAt: instant.nullable(), lastCompletedAt: instant.nullable(),
    inProgress: z.boolean(), lastErrorCode: errorCode }).strict(),
  deliveries: z.object({ pending: count, unconfirmed: count, expired: count, reserved: count,
    lastAcceptedAt: instant.nullable() }).strict(),
  clients: z.array(z.object({ clientId: z.enum(ids), recipientReady: z.boolean(), pending: count,
    unconfirmed: count, lastErrorCode: errorCode }).strict()).min(baseIds.length).max(ids.length),
}).strict().refine(value => {
  const present = new Set(value.clients.map(client => client.clientId));
  return present.size === value.clients.length && baseIds.every(id => present.has(id));
}, "บัญชีแจ้งเตือนไม่ครบหรือซ้ำ")
  .refine(({ quota: q }) => q.state === "UNAVAILABLE" ? q.errorCode !== null
    : q.errorCode === null && q.checkedAt !== null && q.used !== null && (q.state === "UNLIMITED" ? q.limit === null
      : q.limit !== null && (q.state === "EXHAUSTED" ? q.used >= q.limit : q.used < q.limit)), "สถานะโควตายังไม่ยืนยัน");
export type LineHealth = z.infer<typeof lineHealthSchema>;
export function fetchLineHealth(signal?: AbortSignal) {
  return request(lineHealthSchema, "สถานะแจ้งเตือน LINE", () => http.get("/automation/budget/line-health", { signal }));
}
