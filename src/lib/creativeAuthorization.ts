export const maxCreativeRows = 30_000;
export const maxCreativeFileSize = 5 * 1024 * 1024;
export const authorizationNeeded = "Authorization needed";

type Cell = string | number | null;
type Amounts = { revenue: number | null; orders: number | null; cost: number | null; impressions: number | null };
type Creative = Amounts & {
  id: string; handle: string | null; status: string; currency: string | null; roi: number | null; products: number;
};
type ProductRow = Creative & { product: string | null };
type Report = { rows: Creative[]; scanned: number; ambiguous: number; impreciseIds: number };

const columns = {
  id: "video id", product: "product id", creator: "username", status: "authorization status",
  revenue: "gross revenue", orders: "sku orders", cost: "cost", roi: "roi", impressions: "product ad impressions", currency: "currency",
} as const;

function text(value: Cell | undefined) { return typeof value === "string" ? value.trim() : ""; }
function amount(value: Cell | undefined) {
  const normalized = text(value).replaceAll(",", "");
  const number = typeof value === "number" ? value : /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
  return Number.isFinite(number) ? number : null;
}
function summarize(rows: ProductRow[], key: keyof Amounts) {
  const values = rows.map(row => row[key]);
  if (values.some(value => value == null)) return null;
  return values.reduce<number>((sum, value) => sum + value!, 0);
}
const ran = (row: Amounts) => (row.cost ?? 0) > 0 || (row.impressions ?? 0) > 0;

export function summarizeCreativeAuthorization(cells: Cell[][]): Report {
  if (cells.length > maxCreativeRows + 1) throw new Error("ไฟล์เกิน 30,000 แถว กรุณาแบ่งช่วงรายงาน");
  const [headers = [], ...data] = cells;
  const names = headers.map(cell => text(cell).toLowerCase());
  const indexes = Object.fromEntries(Object.entries(columns).map(([key, name]) => [key, names.indexOf(name)])) as Record<keyof typeof columns, number>;
  if (Object.values(indexes).some(index => index < 0)) {
    throw new Error("ไม่พบคอลัมน์ครบของไฟล์ GMV Max → Creatives (ใช้รายงานภาษาอังกฤษ)");
  }

  const videos = new Map<string, ProductRow[]>();
  let scanned = 0;
  let impreciseIds = 0;
  for (const row of data) {
    if (!row.some(value => value !== null && value !== "")) continue;
    scanned++;
    const rawId = row[indexes.id];
    const id = text(rawId);
    if (!/^\d{16,24}$/.test(id)) {
      if (typeof rawId === "number" || /\d[eE][+-]?\d/.test(id)) impreciseIds++;
      continue;
    }
    const rawProduct = text(row[indexes.product]);
    const handle = text(row[indexes.creator]).replace(/^@/, "");
    const currency = text(row[indexes.currency]);
    const record: ProductRow = {
      id, handle: /^[\w.]{1,24}$/.test(handle) ? handle : null, status: text(row[indexes.status]),
      product: /^\d{1,24}$/.test(rawProduct) ? rawProduct : null,
      revenue: amount(row[indexes.revenue]), orders: amount(row[indexes.orders]),
      cost: amount(row[indexes.cost]), roi: amount(row[indexes.roi]), impressions: amount(row[indexes.impressions]),
      currency: /^[A-Z]{3}$/.test(currency) ? currency : null, products: 1,
    };
    const previous = videos.get(id);
    if (previous) previous.push(record);
    else videos.set(id, [record]);
  }

  const results: Creative[] = [];
  let ambiguous = 0;
  for (const records of videos.values()) {
    if (!records.some(row => row.status.toLowerCase() === authorizationNeeded.toLowerCase()) || !records.some(ran)) continue;
    const unique = [...new Map(records.map(row => [JSON.stringify(row), row])).values()];
    const [first] = unique;
    if (!first) continue;
    const differentStatus = unique.some(row => row.status.toLowerCase() !== authorizationNeeded.toLowerCase());
    const handles = new Set(unique.flatMap(row => row.handle ? [row.handle.toLowerCase()] : []));
    const currency = new Set(unique.map(row => row.currency));
    const repeatedProduct = new Set(unique.map(row => row.product)).size !== unique.length;
    // Repeated nonzero totals across products may be a video-level total repeated on each product.
    const active = unique.filter(row => ran(row) || (row.revenue ?? 0) !== 0 || (row.orders ?? 0) !== 0);
    const metricsUnique = new Set(active.map(row => JSON.stringify([row.revenue, row.orders, row.cost, row.impressions]))).size;
    const unclearGrain = unique.length > 1 && (unique.some(row => !row.product) || repeatedProduct || metricsUnique < active.length);
    if (differentStatus || handles.size > 1 || currency.size > 1 || unclearGrain) {
      ambiguous++;
      continue;
    }
    results.push({
      id: first.id, handle: unique.find(row => row.handle)?.handle ?? null, status: first.status, currency: first.currency,
      revenue: summarize(unique, "revenue"), orders: summarize(unique, "orders"),
      cost: summarize(unique, "cost"), impressions: summarize(unique, "impressions"),
      roi: unique.length === 1 ? first.roi : null, products: unique.length,
    });
  }
  if (new Set(results.map(row => row.currency)).size > 1) {
    throw new Error("พบสกุลเงินต่างกันหรือระบุไม่ครบ กรุณาใช้ไฟล์ของร้านและสกุลเงินเดียว");
  }
  results.sort((a, b) => (b.revenue ?? -Infinity) - (a.revenue ?? -Infinity) || a.id.localeCompare(b.id));
  return { rows: results, scanned, ambiguous, impreciseIds };
}

export function parseCreativeReportDates(filename: string) {
  const match = /(?:^|\s)(\d{8})\s*[-–]\s*(\d{8})\.xlsx$/i.exec(filename);
  if (!match?.[1] || !match[2]) return null;
  const day = (compact: string) => compact.slice(0, 4) + "-" + compact.slice(4, 6) + "-" + compact.slice(6);
  const from = day(match[1]), to = day(match[2]);
  return validCreativeReportDates(from, to) ? { from, to } : null;
}

export function validCreativeReportDates(from: string, to: string) {
  const valid = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
    && new Date(day).toISOString().slice(0, 10) === day;
  return valid(from) && valid(to) && from <= to;
}
