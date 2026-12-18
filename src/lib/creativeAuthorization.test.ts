import { describe, expect, it } from "vitest";
import { parseCreativeReportDates, summarizeCreativeAuthorization } from "./creativeAuthorization";

const headers = ["Video ID", "Product ID", "Username", "Authorization status", "Gross revenue", "SKU orders", "Cost", "ROI", "Product ad impressions", "Currency"];
const video = "1111111111111111111";
const other = "1111111111111111112";
const row = (id: string | number = video, product = "123", revenue: string | number = "10.25", cost = "5.00", impressions = 0, status = "Authorization needed") =>
  [id, product, "fixture_creator", status, revenue, 2, cost, "3.04", impressions, "THB"];

describe("GMV Max Creatives import", () => {
  it("keeps long IDs as text, requires paid signals, and orders by revenue instead of ROI", () => {
    const data = summarizeCreativeAuthorization([headers,
      row(video), row(other, "123", "0", "0", 3),
      row("1111111111111111113", "123", 100, "0"), row("1111111111111111114", "123", 90, "2", 0, "Authorized"),
      row("1111111111111111115", "123", 90, "2", 0, ""),
      row(1111111111111111116)]);
    expect(data.rows.map(r => r.id)).toEqual([video, other]);
    expect(data.rows[0]).toMatchObject({ roi: 3.04, revenue: 10.25, cost: 5, impressions: 0 });
    expect(data.impreciseIds).toBe(1);
  });

  it("deduplicates copies and combines additive metrics across distinct products without calculating ROI", () => {
    const first = row();
    const result = summarizeCreativeAuthorization([headers, first, first, row(video, "124", 30, "0", 4)]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toMatchObject({ revenue: 40.25, orders: 4, cost: 5, impressions: 4, roi: null, products: 2 });
  });

  it("omits conflicting statuses or totals that are unsafe to add", () => {
    const result = summarizeCreativeAuthorization([headers,
      row(), row(video, "124", 30, "1", 4, "Authorized"),
      row(other), row(other, "124")]);
    expect(result.rows).toEqual([]);
    expect(result.ambiguous).toBe(2);
  });

  it("keeps unavailable metrics separate from explicit zeros", () => {
    const data = summarizeCreativeAuthorization([headers, row(video, "123", "—", "-", 1)]);
    expect(data.rows[0]).toMatchObject({ revenue: null, cost: null, impressions: 1 });
  });

  it("reads a valid reporting period from a TikTok export filename", () => {
    expect(parseCreativeReportDates("Creatives 20260102 - 20260201.xlsx")).toEqual({ from: "2026-01-02", to: "2026-02-01" });
    expect(parseCreativeReportDates("Creatives 20260230 - 20260301.xlsx")).toBeNull();
  });
});
