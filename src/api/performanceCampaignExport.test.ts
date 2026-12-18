import { describe, expect, it, vi } from "vitest";
import { fetchAdsCampaignCatalog, fetchAdsCampaigns } from "./performance";
import { http } from "./client";

vi.mock("./client", () => ({
  http: { get: vi.fn() },
  request: async (schema: { parse(value: unknown): unknown }, _name: string, load: () => Promise<{ data: unknown }>) =>
    schema.parse((await load()).data),
}));

const range = { from: "2026-11-01", to: "2026-11-07" };
const row = { id: "11", name: "Demo", objective: "TRAFFIC", upperFunnel: false };
const signal = new AbortController().signal;

describe("campaign catalog and PowerPoint report data", () => {
  it("keeps all catalog entries but returns only period activity to the export", async () => {
    vi.mocked(http.get).mockResolvedValue({ data: { reportComplete: true, campaigns: [
      { ...row, values: { impressions: 12 } },
      { ...row, id: "12", values: {} },
    ] } });
    expect((await fetchAdsCampaignCatalog("1", range, signal)).campaigns).toHaveLength(2);
    expect((await fetchAdsCampaigns("1", range, signal)).map(c => c.id)).toEqual(["11"]);
  });
  it("still accepts the older API response and does not treat a failed report as empty", async () => {
    vi.mocked(http.get).mockResolvedValueOnce({ data: { campaigns: [{ ...row, values: { spend: 15 } }] } });
    expect(await fetchAdsCampaigns("1", range, signal)).toHaveLength(1);
    vi.mocked(http.get).mockResolvedValueOnce({ data: { reportComplete: false, campaigns: [] } });
    await expect(fetchAdsCampaigns("1", range, signal)).rejects.toThrow();
  });
});
