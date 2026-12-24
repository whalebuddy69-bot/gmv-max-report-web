import type { MetricValues } from "@/api/performance";

export const campaignMetricDefaults = ["spend","reach","impressions","cpm","clicks","ctr","cpc",
  "videoViews","views2s","views6s","completedViews","conversions"] as const;
export const campaignMetricOptions = [...campaignMetricDefaults,"frequency","costPer1000Reached",
  "costPerVideoView","costPer6sView","completionRate","view6sRate","videosAdvertised","purchase","roas","revenue"] as const;
export type CampaignMetric = typeof campaignMetricOptions[number];

export function readCampaignMetrics(saved: string | null): CampaignMetric[] {
  try {
    const raw: unknown = saved == null ? null : JSON.parse(saved);
    if (Array.isArray(raw)) {
      const valid = [...new Set(raw.filter((x): x is CampaignMetric =>
        typeof x === "string" && (campaignMetricOptions as readonly string[]).includes(x)))];
      if (valid.length) return valid;
    }
  } catch { /* Old or invalid preference. */ }
  return [...campaignMetricDefaults];
}

function rate(a: number | null | undefined, b: number | null | undefined, factor = 1) {
  return a != null && b != null && b > 0 ? factor * a / b : null;
}
export function withCampaignRates(v: MetricValues): MetricValues {
  return {
    ...v,
    frequency: rate(v.impressions, v.reach),
    costPer1000Reached: rate(v.spend, v.reach, 1000),
    costPerVideoView: rate(v.spend, v.videoViews),
    costPer6sView: rate(v.spend, v.views6s),
    completionRate: rate(v.completedViews, v.videoViews, 100),
    view6sRate: rate(v.views6s, v.videoViews, 100),
  };
}

/** Reorder only already-selected metric IDs; identifiers such as Campaign stay outside the array. */
export function reorderMetricColumns<T extends string>(columns:readonly T[],from:string,to:string):T[]{
  const a=columns.findIndex(c=>c===from),b=columns.findIndex(c=>c===to);
  if(a<0||b<0||a===b)return [...columns];
  const next=[...columns];const [moved]=next.splice(a,1);if(moved!==undefined)next.splice(b,0,moved);
  return next;
}
