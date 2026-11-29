import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PILOT_BUDGET_CLIENT_ID } from "@/api/automation";
import { BOOMKAN_CAP_CLIENT_ID, SRIHIW_CAP_CLIENT_ID, type BudgetCapStatus } from "@/api/automationBudget";
import { http } from "@/api/client";
import { canConfirmBudgetCap, parseBudgetBaht } from "@/lib/automationBudget";
import { BudgetCapEditor, budgetCapSettingsUnavailable } from "./BudgetCapEditor";

const readAt = "2026-11-09T08:30:00.000Z";
const now = Date.parse(readAt);
const status: BudgetCapStatus = { clientId: BOOMKAN_CAP_CLIENT_ID, capEditAllowed: true, cap: {
  revision: 7, campaignCapMinor: 500_000, clientDailyCapMinor: 500_000, readAt, locked: false,
} };
const render = (data: BudgetCapStatus | null, options: { loading?: boolean; active?: boolean; blocked?: boolean } = {}) => {
  vi.spyOn(Date, "now").mockReturnValue(now);
  return renderToStaticMarkup(<BudgetCapEditor active={options.active ?? true} blocked={options.blocked} variant="settings"
    clientId={BOOMKAN_CAP_CLIENT_ID} displayName="Synthetic Boomkan" status={data} loading={options.loading ?? false}
    refreshStatus={async () => {}} />);
};
const input = (html: string) => html.match(/<input\b[^>]*>/)?.[0];

afterEach(() => vi.restoreAllMocks());

describe("expanded Daily Ceiling settings", () => {
  it("shows a direct verified local amount with a review action, but never confirms, writes or opens an editing session on mount", () => {
    vi.spyOn(Date, "now").mockReturnValue(now);
    const post = vi.spyOn(http, "post");
    const refresh = vi.fn(async () => {});
    const editing = vi.fn();
    const html = renderToStaticMarkup(<BudgetCapEditor active variant="settings" clientId={BOOMKAN_CAP_CLIENT_ID}
      displayName="Synthetic Boomkan" status={status} loading={false} refreshStatus={refresh} onEditingChange={editing} />);
    expect(html).toContain(">Daily Ceiling</h2>");
    expect(input(html)).toContain('inputMode="decimal"');
    expect(input(html)).toContain('value="5,000.00"');
    expect(input(html)).not.toContain('disabled=""');
    expect(html).toContain("ตรวจเพดานใหม่");
    expect(html).not.toContain("ยืนยันเพดานใหม่");
    expect(html).not.toContain("แก้เพดานงบ</button>");
    expect(html).not.toContain("aria-expanded");
    expect(post).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(editing).not.toHaveBeenCalled();
  });

  it.each([
    ["missing", null, "ยังไม่มีเพดานและสิทธิ์ล่าสุดที่ยืนยันได้"],
    ["wrong Creator", { ...status, clientId: SRIHIW_CAP_CLIENT_ID }, "ยังไม่มีเพดานและสิทธิ์ล่าสุดที่ยืนยันได้"],
    ["unauthorized", { ...status, capEditAllowed: false }, "บัญชีนี้ยังไม่มีสิทธิ์แก้เพดานจากเว็บ"],
    ["locked", { ...status, cap: { ...status.cap!, locked: true } }, "มีรายการปรับงบที่ยังต้องตรวจสอบ"],
    ["stale", { ...status, cap: { ...status.cap!, readAt: "2026-11-09T08:29:00.000Z" } }, "ข้อมูลเพดานหมดอายุ"],
    ["locked without edit capability", { ...status, capEditAllowed: false, cap: { ...status.cap!, locked: true } }, "มีรายการปรับงบที่ยังต้องตรวจสอบ"],
    ["different cap policies", { ...status, cap: { ...status.cap!, campaignCapMinor: 400_000 } }, "เพดานต่อแคมเปญและเพดานรวมยังไม่ตรงกัน"],
    ["exhausted revision", { ...status, cap: { ...status.cap!, revision: Number.MAX_SAFE_INTEGER } }, "ยังยืนยันเงื่อนไขการแก้เพดานไม่ได้"],
  ] as const)("keeps %s data visible as unavailable with a disabled field and retry", (_name, data, reason) => {
    const post = vi.spyOn(http, "post");
    const html = render(data);
    expect(html).toContain(">Daily Ceiling</h2>");
    expect(input(html)).toContain('disabled=""');
    expect(html).toContain(reason);
    expect(html).toContain("ตรวจเพดานล่าสุด");
    expect(budgetCapSettingsUnavailable(data, BOOMKAN_CAP_CLIENT_ID, now)).toContain(reason);
    expect(post).not.toHaveBeenCalled();
  });

  it.each([{ loading: true }, { blocked: true }, { active: false }])("disables the direct field when loading or the caller blocks editing (%j)", (options) => {
    const html = render(status, options);
    expect(input(html)).toContain('disabled=""');
    expect(input(html)).toContain('value=""');
    expect(html).toContain('role="status"');
    expect(html).not.toContain("ยืนยันเพดานใหม่");
  });

  it("never invents an initial ceiling or permissions, including an explicitly authorized unset Creator", () => {
    const unset: BudgetCapStatus = { ...status, cap: null };
    const html = render(unset);
    expect(input(html)).toContain('value=""');
    expect(input(html)).not.toContain('disabled=""');
    expect(html).toContain("ยังไม่ได้ตั้งเพดานงบ");
    expect(html).not.toContain("฿");
    expect(html).not.toContain("30,000");
    expect(budgetCapSettingsUnavailable(unset, BOOMKAN_CAP_CLIENT_ID, now)).toBeNull();
    expect(input(render({ ...unset, capEditAllowed: false }))).toContain('disabled=""');
    expect(budgetCapSettingsUnavailable({ ...unset, clientId: PILOT_BUDGET_CLIENT_ID }, PILOT_BUDGET_CLIENT_ID, now)).not.toBeNull();
  });

  it("retains money validation and fresh revision, lock and permission checks for explicit confirmation", () => {
    const review = { expectedRevision: 7, currentCapMinor: 500_000, capMinor: parseBudgetBaht("6,000.25")! };
    expect(review.capMinor).toBe(600_025);
    expect(canConfirmBudgetCap(review, status, BOOMKAN_CAP_CLIENT_ID, now)).toBe(true);
    for (const amount of ["0", "-1", "1e5", "1.001", "1,2.00"]) expect(parseBudgetBaht(amount)).toBeNull();
    for (const changed of [
      { ...status, capEditAllowed: false },
      { ...status, cap: { ...status.cap!, locked: true } },
      { ...status, cap: { ...status.cap!, revision: 8 } },
      { ...status, cap: { ...status.cap!, campaignCapMinor: 510_000, clientDailyCapMinor: 510_000 } },
    ]) expect(canConfirmBudgetCap(review, changed, BOOMKAN_CAP_CLIENT_ID, now)).toBe(false);
    expect(canConfirmBudgetCap(review, status, BOOMKAN_CAP_CLIENT_ID, now + 46_000)).toBe(false);
    expect(canConfirmBudgetCap(review, status, SRIHIW_CAP_CLIENT_ID, now)).toBe(false);
    expect(canConfirmBudgetCap({ ...review, capMinor: 500_000 }, status, BOOMKAN_CAP_CLIENT_ID, now)).toBe(false);
  });
});
