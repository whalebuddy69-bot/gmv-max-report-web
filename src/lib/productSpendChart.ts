import type { RankEntry } from "@/api/performance";

export function productSpendChart(items: readonly RankEntry[]) {
  const check = (value: number | null) => value != null && Number.isFinite(value) ? value : null;
  const rows = items.map(({ id, name, grossRevenue, cost }) => ({ id, name, gmv: check(grossRevenue), spend: check(cost) }))
    .sort((a,b) => (b.gmv ?? -Infinity) - (a.gmv ?? -Infinity) || a.name.localeCompare(b.name))
    .slice(0, 5);
  return { rows, scale: Math.max(1, ...rows.flatMap(row => [row.gmv ?? 0, row.spend ?? 0])) };
}
