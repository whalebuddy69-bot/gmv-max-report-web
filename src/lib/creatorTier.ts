export const creatorTiers = [
  { id: "nano", label: "Nano", range: "1,000–9,999", min: 1_000, max: 9_999 },
  { id: "micro", label: "Micro", range: "10,000–99,999", min: 10_000, max: 99_999 },
  { id: "mid", label: "Mid+", range: "100,000+", min: 100_000, max: Infinity },
] as const;
export type CreatorTier = typeof creatorTiers[number]["id"] | "starter" | "unknown";
export type CreatorProfile = { followers: number | null; medianViews: number | null; fit: "high" | "medium" | "low" | null };
export const emptyCreatorProfile: CreatorProfile = { followers: null, medianViews: null, fit: null };

export function creatorTier(followers: number | null | undefined): CreatorTier {
  if (followers == null || !Number.isSafeInteger(followers) || followers < 0) return "unknown";
  return creatorTiers.find(t => followers >= t.min && followers <= t.max)?.id ?? "starter";
}

export function creatorCount(raw: string) {
  const clean = raw.trim().replace(/[, ]/g, "");
  if (!clean) return null;
  const n = Number(clean);
  if (!/^\d+$/.test(clean) || !Number.isSafeInteger(n) || n < 0) throw Error("กรอกเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป");
  return n;
}

export function readCreatorProfiles(raw: string | null): Record<string, CreatorProfile> {
  const result: Record<string, CreatorProfile> = Object.create(null);
  if (!raw) return result;
  try {
    const value: unknown = JSON.parse(raw);
    if (value == null || typeof value !== "object" || Array.isArray(value)) return result;
    const safe = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : null;
    for (const [key, data] of Object.entries(value)) {
      if (data == null || typeof data !== "object" || Array.isArray(data)) continue;
      result[key] = {
        followers: safe(data.followers), medianViews: safe(data.medianViews),
        fit: data.fit === "high" || data.fit === "medium" || data.fit === "low" ? data.fit : null,
      };
    }
  } catch { /* Invalid local edits are not treated as profile data. */ }
  return result;
}
