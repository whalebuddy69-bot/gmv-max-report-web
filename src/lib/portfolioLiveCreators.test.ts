import { describe, expect, it } from "vitest";
import type { LiveCreatorDay } from "@/api/liveDaily";
import { creatorReportWindows, rollupLiveCreators } from "./portfolioLiveCreators";
const fixture = (day: string, id: string, spend: number | null, gmv: number): LiveCreatorDay => ({
  day, key: btoa(day + ":" + id), creator: id === "unknown" ? null : "Demo Creator",
  spend, gmv, orders: 1, roi: null, provisional: false, campaignCount: 1,
});
describe("Customer LIVE creator report", () => {
  it("covers the selected month in non-overlapping 14-day windows", () => {
    expect(creatorReportWindows({ from: "2026-12-01", to: "2026-12-31" })).toEqual([
      { from: "2026-12-01", to: "2026-12-14" }, { from: "2026-12-15", to: "2026-12-28" },
      { from: "2026-12-29", to: "2026-12-31" },
    ]);
  });
  it("groups by provider identity, not display name, and recomputes ROI from totals", () => {
    const first = fixture("2026-12-01", "id:100", 10, 100);
    const result = rollupLiveCreators([first, first, fixture("2026-12-02", "id:100", 90, 180),
      fixture("2026-12-01", "id:200", 5, 10), fixture("2026-12-01", "unknown", null, 4)]);
    expect(result.map(r => [r.key, r.days, r.spend, r.gmv, r.roi])).toEqual([
      ["id:100", 2, 100, 280, 2.8], ["id:200", 1, 5, 10, 2], ["unknown", 1, null, 4, null],
    ]);
  });
});
