import type { LiveCreatorDay } from "@/api/liveDaily";
import type { DateRange } from "@/api/performance";

const DAY = 86_400_000;
export function creatorReportWindows(range: DateRange): DateRange[] {
  const from = Date.parse(range.from), to = Date.parse(range.to);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from || to - from > 30 * DAY) return [];
  const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const chunks: DateRange[] = [];
  for (let start = from; start <= to; start += 14 * DAY) chunks.push({from: date(start), to: date(Math.min(to, start + 13 * DAY))});
  return chunks;
}

function identity(row: LiveCreatorDay) {
  try {
    // LIVE Daily's opaque drill-down key encodes the date followed by a provider identity.
    const data = Uint8Array.from(atob(row.key.replace(/-/g, "+").replace(/_/g, "/")), ch => ch.charCodeAt(0));
    const raw = new TextDecoder("utf-8", { fatal: true }).decode(data);
    if (raw.startsWith(row.day + ":")) {
      const id = raw.slice(row.day.length + 1);
      if (/^id:[A-Za-z0-9_-]{1,96}$/.test(id) || /^name:.+/.test(id) || id === "unknown") return id;
    }
  } catch { /* Without a valid provider key, do not merge different accounts by display name. */ }
  return "row:" + row.day + ":" + row.key;
}

export function rollupLiveCreators(rows: readonly LiveCreatorDay[]) {
  const byCreator = new Map<string, LiveCreatorDay[]>();
  for (const row of new Map(rows.map(row => [row.day + ":" + row.key, row])).values()) {
    const key = identity(row);
    const group = byCreator.get(key);
    if (group) group.push(row);
    else byCreator.set(key, [row]);
  }
  return [...byCreator].map(([key, days]) => {
    const sum = (field: "spend" | "gmv" | "orders") => days.every(day => day[field] !== null)
      ? days.reduce((amount, day) => amount + (day[field] ?? 0), 0) : null;
    const spend = sum("spend"), gmv = sum("gmv"), orders = sum("orders");
    const creator = [...days].sort((a, b) => b.day.localeCompare(a.day)).find(day => day.creator)?.creator ?? null;
    return { key, creator, identityKind: days.find(day => day.identityKind)?.identityKind, isUnknown: key === "unknown" || (key.startsWith("row:") && !creator),
      days: new Set(days.map(day => day.day)).size, spend, gmv, orders,
      roi: spend !== null && spend > 0 && gmv !== null ? gmv / spend : null,
      provisional: days.some(day => day.provisional) };
  }).sort((a, b) => Number(a.isUnknown) - Number(b.isUnknown) || (b.gmv ?? -1) - (a.gmv ?? -1) || (a.creator ?? "").localeCompare(b.creator ?? ""));
}
