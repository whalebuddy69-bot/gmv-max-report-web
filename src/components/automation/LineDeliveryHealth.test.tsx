import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { lineHealthSchema, type LineHealth } from "@/api/lineHealth";
import { LineDeliveryHealth, lineDeliverySummary } from "./LineDeliveryHealth";

const at = "2026-11-27T12:00:00.000Z", now = Date.parse(at);
const ids = ["punpan_020", "srihiw", "nnshop5719", "ashopbytheta", "myushop4", "bubpa_shop189", "koolkool888", "boomkan", "luckyandrich59"];
const fixture = (): LineHealth => lineHealthSchema.parse({ schemaVersion: 1, checkedAt: at,
  quota: { state: "AVAILABLE", limit: 200, used: 100, checkedAt: at, errorCode: null },
  worker: { lastStartedAt: at, lastCompletedAt: at, inProgress: false, lastErrorCode: null },
  deliveries: { pending: 0, unconfirmed: 0, expired: 0, reserved: 1, lastAcceptedAt: at },
  clients: ids.map(clientId => ({ clientId, recipientReady: true, pending: 0, unconfirmed: 0, lastErrorCode: null })) });
describe("LINE delivery health banner", () => {
  it("accepts the exact original nine and reviewed tenth scope during rollout, never replacing an existing creator", () => {
    const old = fixture();
    expect(lineHealthSchema.safeParse(old).success).toBe(true);
    const next = { ...old, clients: [...old.clients, { clientId: "allmars77", recipientReady: false,
      pending: 0, unconfirmed: 0, lastErrorCode: null }] };
    expect(lineHealthSchema.safeParse(next).success).toBe(true);
    expect(lineHealthSchema.safeParse({ ...next, clients: next.clients.slice(1) }).success).toBe(false);
    expect(lineHealthSchema.safeParse({ ...next, clients: [...next.clients, next.clients[9]] }).success).toBe(false);
  });
  it("shows exhausted quota without equating it with stopped Auto or changing any budget", () => {
    const value = fixture(); value.quota.state = "EXHAUSTED"; value.quota.used = 200;
    expect(lineDeliverySummary(value, now)).toEqual({ warning: true, title: "LINE ส่งแจ้งเตือนไม่ได้ · โควตาถึงเพดาน" });
  });
  it("never treats unavailable, stale or authorization-failed information as healthy", () => {
    const value = fixture();
    expect(lineDeliverySummary(value, now + 121_000).warning).toBe(true);
    expect(lineDeliverySummary(value, now - 3000).warning).toBe(true);
    value.quota.state = "UNAVAILABLE"; value.quota.errorCode = "LINE_AUTH_ERROR";
    expect(lineDeliverySummary(value, now).title).toContain("สิทธิ์");
    value.quota.errorCode = "LINE_TRANSPORT_ERROR";
    expect(lineDeliverySummary(value, now).warning).toBe(true);
  });
  it("rejects invalid clock values and independently expires old or future quota evidence", () => {
    expect(lineDeliverySummary(fixture(), Number.NaN).warning).toBe(true);
    expect(lineDeliverySummary(fixture(), Number.POSITIVE_INFINITY).warning).toBe(true);
    let value = fixture(); value.checkedAt = "2026-11-27T12:00:00+99:99";
    expect(lineDeliverySummary(value, now).warning).toBe(true);
    for (const checkedAt of ["2026-11-27T11:56:59.000Z", "2026-11-27T12:00:03.000Z", "2026-11-27T12:00:00+24:00"]) {
      value = fixture(); value.quota.checkedAt = checkedAt;
      expect(lineDeliverySummary(value, now)).toMatchObject({ warning: true, title: expect.stringContaining("โควตา LINE เก่าหรือเวลาไม่ถูกต้อง") });
    }
    value = fixture(); value.quota.checkedAt = null;
    expect(lineDeliverySummary(value, now).warning).toBe(true);
  });
  it("does not treat future, malformed, or hung in-progress worker evidence as healthy", () => {
    for (const lastCompletedAt of ["2026-11-27T12:00:03.000Z", "2026-11-27T12:00:00+99:99"]) {
      const value = fixture(); value.worker.lastCompletedAt = lastCompletedAt;
      expect(lineDeliverySummary(value, now).warning).toBe(true);
    }
    let value = fixture(); value.worker.lastStartedAt = "2026-11-27T12:00:03.000Z";
    expect(lineDeliverySummary(value, now).warning).toBe(true);
    value = fixture(); value.worker.inProgress = true; value.worker.lastStartedAt = "2026-11-27T11:56:59.000Z";
    expect(lineDeliverySummary(value, now).warning).toBe(true);
    value = fixture(); value.worker.inProgress = true; value.worker.lastStartedAt = null;
    expect(lineDeliverySummary(value, now).warning).toBe(true);
  });
  it("detects missing worker completion, queued work, recipient readiness and unconfirmed historical sends", () => {
    let value = fixture(); value.worker.lastCompletedAt = null;
    expect(lineDeliverySummary(value, now).warning).toBe(true);
    value = fixture(); value.worker.lastCompletedAt = new Date(now - 181_000).toISOString();
    expect(lineDeliverySummary(value, now).warning).toBe(true);
    value = fixture(); value.clients[0]!.recipientReady = false;
    expect(lineDeliverySummary(value, now).title).toContain("ผู้รับ");
    value = fixture(); value.deliveries.pending = 2;
    expect(lineDeliverySummary(value, now).title).toContain("รอส่ง");
    value = fixture(); value.deliveries.unconfirmed = 2;
    expect(lineDeliverySummary(value, now).title).toContain("เดิม");
    expect(lineDeliverySummary(fixture(), now)).toMatchObject({ warning: false });
  });
  it("rejects unknown/duplicate accounts, raw diagnostics and inconsistent quota data", () => {
    const value = fixture();
    expect(lineHealthSchema.safeParse({ ...value, token: "never-return-this" }).success).toBe(false);
    expect(lineHealthSchema.safeParse({ ...value, clients: [...value.clients.slice(0, 8), value.clients[0]] }).success).toBe(false);
    expect(lineHealthSchema.safeParse({ ...value, clients: [{ ...value.clients[0], clientId: "foreign" }, ...value.clients.slice(1)] }).success).toBe(false);
    expect(lineHealthSchema.safeParse({ ...value, quota: { ...value.quota, used: 200 } }).success).toBe(false);
    for (const invalid of ["2026-11-27T12:00:00+99:99", "2026-11-27T12:00:00+24:00"]) {
      for (const payload of [
        { ...value, checkedAt: invalid }, { ...value, quota: { ...value.quota, checkedAt: invalid } },
        { ...value, worker: { ...value.worker, lastStartedAt: invalid } },
        { ...value, worker: { ...value.worker, lastCompletedAt: invalid } },
        { ...value, deliveries: { ...value.deliveries, lastAcceptedAt: invalid } },
      ]) expect(lineHealthSchema.safeParse(payload).success).toBe(false);
    }
  });
  it("warns and displays expired historical notices without replaying or implying zero unsent history", () => {
    const value = fixture(); value.deliveries.expired = 3;
    expect(lineDeliverySummary(value, now)).toEqual({ warning: true, title: "LINE มีข้อความเดิมหมดเวลารอส่ง" });
    const query = new QueryClient(), fresh = new Date().toISOString();
    value.checkedAt = fresh; value.quota.checkedAt = fresh; value.worker.lastStartedAt = fresh; value.worker.lastCompletedAt = fresh;
    query.setQueryData(["automation", "line-health", 27], value);
    const html = renderToStaticMarkup(<QueryClientProvider client={query}><LineDeliveryHealth userId={27} /></QueryClientProvider>);
    expect(html).toContain("LINE มีข้อความเดิมหมดเวลารอส่ง"); expect(html).toContain("หมดเวลารอส่ง"); expect(html).toContain("3");
    expect(html).not.toContain("LINE พร้อมรับคำขอแจ้งเตือน"); expect(html).toContain("ไม่รื้อประวัติที่จบแล้วมาส่งซ้ำ");
    query.clear();
  });
  it("renders malformed cached timestamps defensively instead of crashing the Automation screen", () => {
    const query = new QueryClient(), value = fixture(); value.checkedAt = "2026-11-27T12:00:00+99:99";
    query.setQueryData(["automation", "line-health", 27], value);
    const html = renderToStaticMarkup(<QueryClientProvider client={query}><LineDeliveryHealth userId={27} /></QueryClientProvider>);
    expect(html).toContain("ยังยืนยันการส่งไม่ได้"); expect(html).toContain("ตรวจล่าสุด —");
    query.clear();
  });
  it("renders only read controls, clearly separating LINE health from ad execution", () => {
    const query = new QueryClient();
    const value = fixture(); value.quota.state = "EXHAUSTED"; value.quota.used = 200;
    const fresh = new Date().toISOString();
    value.checkedAt = fresh; value.quota.checkedAt = fresh;
    value.worker.lastStartedAt = fresh; value.worker.lastCompletedAt = fresh;
    query.setQueryData(["automation", "line-health", 27], value);
    const html = renderToStaticMarkup(<QueryClientProvider client={query}><LineDeliveryHealth userId={27} /></QueryClientProvider>);
    expect(html).toContain("โควตาถึงเพดาน");
    expect(html).toContain("สถานะ LINE แยกจากการเพิ่มงบ");
    expect(html).toContain("ไม่รื้อประวัติที่จบแล้วมาส่งซ้ำ");
    expect(html).not.toContain('role="switch"');
    expect(html).not.toContain("เปิด Auto");
    query.clear();
  });
});
