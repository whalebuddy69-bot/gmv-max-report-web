import { deltaTone,deltaTextTone } from "@/lib/deltaTone";
import { useState } from "react";
import { BarChart3, Eye, MousePointer2, Wallet } from "lucide-react";
import { DateRangePicker } from "@/components/shared/DateRangePicker";
import "./performance.css";

const demo = [
  { account: "brand", id: "awareness", name: "Brand Awareness · Demo", objective: "Awareness", spend: 2500, impressions: 145000, clicks: 522, results: 104000, unit: "Reach" },
  { account: "brand", id: "traffic", name: "Traffic · Product Page", objective: "Traffic", spend: 3410, impressions: 92600, clicks: 2718, results: 1830, unit: "Landing Page Views" },
  { account: "brand", id: "engagement", name: "Engagement · Content Test", objective: "Engagement", spend: 2840, impressions: 87000, clicks: 986, results: 2410, unit: "Post Engagements" },
  { account: "commerce", id: "leads", name: "Leads · Instant Form", objective: "Leads", spend: 5150, impressions: 47800, clicks: 828, results: 60, unit: "Leads" },
  { account: "commerce", id: "sales", name: "Sales · Retargeting", objective: "Sales", spend: 4250, impressions: 39000, clicks: 861, results: 38, unit: "Purchases" },
];
const daily = [5, 7, 6, 9, 8, 9, 7, 10, 8, 12, 11, 14, 10, 13];
const days = daily.map((weight, i) => ({
  date: new Date(Date.UTC(2026, 10, 28 + i)).toISOString().slice(0, 10), weight,
}));
const firstDate = "2026-11-28";
const lastDate = "2026-12-11";
const defaultFrom = "2026-12-05";
const accounts = { brand: "Demo · Brand", commerce: "Demo · Commerce" };
const objectives = [...new Set(demo.map(row => row.objective))];
const dayLabel = (date: string) => new Intl.DateTimeFormat("th-TH", {
  day: "numeric", month: "short", timeZone: "UTC",
}).format(new Date(date + "T00:00:00Z"));
const num = new Intl.NumberFormat("th-TH");
const money = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const currency = (value: number) => "฿" + money.format(value);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const metricDefs = [
  { id: "spend", label: "ยอดใช้จ่าย", icon: Wallet, number: (s: Stats) => s.spend, format: (s: Stats) => currency(s.spend) },
  { id: "impressions", label: "Impressions", icon: Eye, number: (s: Stats) => s.impressions, format: (s: Stats) => num.format(s.impressions) },
  { id: "clicks", label: "Link Clicks", icon: MousePointer2, number: (s: Stats) => s.clicks, format: (s: Stats) => num.format(s.clicks) },
  { id: "ctr", label: "Link CTR", icon: BarChart3, number: (s: Stats) => s.impressions ? s.clicks / s.impressions : null, format: (s: Stats) => s.impressions ? (s.clicks / s.impressions * 100).toFixed(2) + "%" : "—" },
  { id: "cpm", label: "CPM", icon: Wallet, number: (s: Stats) => s.impressions ? s.spend * 1000 / s.impressions : null, format: (s: Stats) => s.impressions ? currency(s.spend * 1000 / s.impressions) : "—" },
  { id: "cpc", label: "Cost per Link Click", icon: MousePointer2, number: (s: Stats) => s.clicks ? s.spend / s.clicks : null, format: (s: Stats) => s.clicks ? currency(s.spend / s.clicks) : "—" },
  { id: "results", label: "Results", icon: BarChart3, number: (s: Stats) => s.results ?? null,
    format: (s: Stats) => s.results == null ? "—" : num.format(s.results) + (s.unit ? " " + s.unit : "") },
  { id: "cpr", label: "Cost per Result", icon: Wallet, number: (s: Stats) => s.results ? s.spend / s.results : null, format: (s: Stats) => s.results ? currency(s.spend / s.results) : "—" },
] as const;
type Stats = { spend: number; impressions: number; clicks: number; results?: number; unit?: string };
type MetricId = typeof metricDefs[number]["id"];
const defaults: MetricId[] = ["spend", "impressions", "clicks", "ctr"];
const comparisonDefaults: MetricId[] = ["spend", "impressions", "clicks"];
const dayMs = 86_400_000;
const precedingRange = (from: string, to: string) => {
  const a = Date.parse(from), b = Date.parse(to);
  if (!from || !to || !Number.isFinite(a) || !Number.isFinite(b) || a > b) return ["", ""] as const;
  const iso = (value: number) => new Date(value).toISOString().slice(0, 10);
  return [iso(a - (b - a + dayMs)), iso(a - dayMs)] as const;
};
const filterField = "min-h-10 w-full rounded-lg border border-border bg-white px-3 py-2 font-normal text-foreground";

const assets = [
  { id: "story", name: "brand-story-15s.mp4", type: "วิดีโอ", format: "9:16 · 15 วินาที", color: "#1d4ed8", headline: "รู้จักแบรนด์ของเรา" },
  { id: "product", name: "creative-traffic-4x5.jpg", type: "รูปภาพ", format: "4:5", color: "#0f766e", headline: "ดูจุดเด่นของสินค้า" },
  { id: "review", name: "customer-review-20s.mp4", type: "วิดีโอ", format: "9:16 · 20 วินาที", color: "#6d28d9", headline: "ฟังเสียงจากลูกค้า" },
  { id: "offer", name: "offer-card-square.jpg", type: "รูปภาพ", format: "1:1", color: "#be185d", headline: "ดูข้อเสนอสำหรับคุณ" },
] as const;
const assetPairs = [[0, 1], [1, 2], [2, 0], [0, 3], [2, 3]] as const;
type Asset = typeof assets[number];
const adVariants = ["Creative A", "Creative B"] as const;
const split = (total: number, weights: readonly number[]) => weights.map((_, i) =>
  Math.round(total * sum(weights.slice(0, i + 1))) - Math.round(total * sum(weights.slice(0, i))));
const ageLabels = ["18–24", "25–34", "35–44", "45–54", "55–64", "65+"];
const placementLabels = ["Facebook Feed", "Instagram Feed", "Instagram Stories", "Instagram Reels", "Facebook Reels"];
function AssetArtwork({ asset }: { asset: Asset }) {
  return <div className="flex min-h-24 flex-col justify-between rounded-xl p-4 text-white" style={{ backgroundColor: asset.color }}>
    <span className="text-xs font-bold tracking-widest">WHALEBUDDY · DEMO</span>
    <span className="text-lg font-bold">{asset.headline}</span>
  </div>;
}
const summaryOptions = { conversions: "จำนวน Conversion", share: "สัดส่วน Conversion", spend: "ค่าแอด", cpa: "ค่าแอดต่อ Conversion" } as const;
type SummaryMetric = keyof typeof summaryOptions;
function MetricPicker({ label, current, change, limit, reset = defaults }: { label: string; current: MetricId[]; change: (next: MetricId[]) => void; limit?: number; reset?: MetricId[] }) {
  return <details className="relative">
    <summary className="cursor-pointer rounded-lg border border-border bg-white px-3 py-2 text-sm font-semibold shadow-sm">{label} ({current.length})</summary>
    <div className="absolute right-0 z-20 mt-2 w-56 space-y-1 rounded-xl border border-border bg-white p-3 shadow-lg">
      {metricDefs.map(metric => <label key={metric.id} className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-sm hover:bg-muted">
        <input type="checkbox" checked={current.includes(metric.id)} disabled={(current.length === 1 && current.includes(metric.id)) || (limit !== undefined && current.length >= limit && !current.includes(metric.id))}
          onChange={event => change(event.target.checked ? [...current, metric.id] : current.filter(id => id !== metric.id))} />{metric.label}
      </label>)}
      <button type="button" className="px-2 py-1.5 text-sm font-semibold text-blue-700" onClick={() => change(reset)}>คืนค่าเมตริก</button>
    </div>
  </details>;
}
type BreakdownRow = { label: string; value: number | null; formatted: string };
function Breakdown({ title, rows }: { title: string; rows: BreakdownRow[] }) {
  const max = Math.max(1, ...rows.map(row => row.value ?? 0));
  return <div className="min-w-0 space-y-3 rounded-xl border border-border bg-white p-4">
    <h3 className="font-semibold">{title}</h3>
    <ul className="space-y-3">{[...rows].sort((a, b) => (b.value ?? -1) - (a.value ?? -1)).map(row =>
      <li key={row.label}>
        <div className="flex justify-between gap-3 text-sm"><span>{row.label}</span><strong>{row.formatted}</strong></div>
        <div className="mt-1 h-2 rounded-full bg-blue-50"><div className="h-full rounded-full bg-blue-600" style={{ width: 100 * (row.value ?? 0) / max + "%" }} /></div>
      </li>)}</ul>
  </div>;
}
export function MetaPage() {
  const [account, setAccount] = useState("all");
  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(lastDate);
  const applyDates = (from: string, to: string) => {
    setDateFrom(from); setDateTo(to);
  };
  const [objective, setObjective] = useState("all");
  const [compare, setCompare] = useState(false);
  const [manualBase, setManualBase] = useState(false);
  const [manualFrom, setBaseFrom] = useState(firstDate);
  const [manualTo, setBaseTo] = useState("2026-12-04");
  const [comparisonMetrics, setComparisonMetrics] = useState<MetricId[]>(comparisonDefaults);
  const [autoFrom, autoTo] = precedingRange(dateFrom, dateTo);
  const baseFrom = compare && manualBase ? manualFrom : autoFrom;
  const baseTo = compare && manualBase ? manualTo : autoTo;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const [conversion, setConversion] = useState("Purchases");
  const [summaryMetric, setSummaryMetric] = useState<SummaryMetric>("conversions");
  const [chartMetric, setChartMetric] = useState<MetricId>("spend");
  const [screen, setScreen] = useState<"campaigns" | "summary">("campaigns");
  const [campaignId, setCampaignId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"ads" | "assets">("assets");
  const [creativeMetrics, setCreativeMetrics] = useState<MetricId[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("wb.meta.creativeMetrics") ?? "null");
      const valid = metricDefs.map(item => item.id).filter(id => Array.isArray(saved) && saved.includes(id));
      return valid.length ? valid : defaults;
    } catch { return defaults; }
  });
  const setCreativeColumns = (next: MetricId[]) => {
    setCreativeMetrics(next);
    try { localStorage.setItem("wb.meta.creativeMetrics", JSON.stringify(next)); } catch { /* optional preference */ }
  };
  const creativeColumns = metricDefs.filter(metric => creativeMetrics.includes(metric.id));
  const [metrics, setMetrics] = useState<MetricId[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("wb.meta.metrics") ?? "null");
      const valid = metricDefs.map(item => item.id).filter(id => Array.isArray(saved) && saved.includes(id));
      return valid.length ? valid : defaults;
    } catch { return defaults; }
  });
  const applyMetrics = (next: MetricId[]) => {
    setMetrics(next);
    try { localStorage.setItem("wb.meta.metrics", JSON.stringify(next)); } catch { /* optional preference */ }
  };
  const selectedMetrics = metricDefs.filter(metric => metrics.includes(metric.id));
  const invalidDates = !dateFrom || !dateTo || dateFrom > dateTo;
  const shownDays = invalidDates ? [] : days.filter(day => day.date >= dateFrom && day.date <= dateTo);
  const shownWeight = sum(shownDays.map(day => day.weight));
  const matching = demo.filter(row => (account === "all" || row.account === account) &&
    (objective === "all" || row.objective === objective));
  const rowsFor = (weight: number) => weight <= 0 ? [] : matching.map(row => {
    const share = weight / sum(daily);
    return { ...row, spend: Math.round(row.spend * share * 100) / 100, impressions: Math.round(row.impressions * share),
      clicks: Math.round(row.clicks * share), results: Math.round(row.results * share) };
  });
  const totals = (items: ReturnType<typeof rowsFor>): Stats => ({
    spend: sum(items.map(row => row.spend)), impressions: sum(items.map(row => row.impressions)), clicks: sum(items.map(row => row.clicks)),
    results: new Set(items.map(row => row.unit)).size === 1 ? sum(items.map(row => row.results)) : undefined,
    unit: new Set(items.map(row => row.unit)).size === 1 ? items[0]?.unit : undefined,
  });
  const rows = rowsFor(shownWeight);
  const current = totals(rows);
  const mixedResults = new Set(rows.map(row => row.unit)).size > 1;
  const chartDefinition = metricDefs.find(item => item.id === chartMetric) ?? metricDefs[0];
  const chartDays = shownDays.map(day => {
    const stats = totals(rowsFor(day.weight));
    return { date: day.date, value: chartDefinition.number(stats), formatted: chartDefinition.format(stats) };
  });
  const chartPeak = Math.max(0, ...chartDays.map(day => day.value ?? 0));
  const invalidBase = !baseFrom || !baseTo || baseFrom > baseTo;
  const availableDates = !invalidDates && dateFrom >= firstDate && dateTo <= lastDate;
  const baselineAvailable = !invalidBase && baseFrom >= firstDate && baseTo <= lastDate;
  const baselineRows = !baselineAvailable ? [] : rowsFor(sum(days.filter(day => day.date >= baseFrom && day.date <= baseTo).map(day => day.weight)));
  const baseline = totals(baselineRows);
  const comparisonRows = comparisonMetrics.map(id => metricDefs.find(metric => metric.id === id)!).map(metric => {
    const now = metric.number(current), before = metric.number(baseline);
    const change = now != null && before != null && before !== 0 && availableDates && rows.length && baselineRows.length
      ? ((now - before) / before) * 100 : null;
    return [metric.label, availableDates && rows.length ? metric.format(current) : "—",
      baselineRows.length ? metric.format(baseline) : "—",
      change == null ? "—" : (deltaTone(change,1)==="positive"?"▲ ":deltaTone(change,1)==="negative"?"▼ ":"= ") + new Intl.NumberFormat("th-TH", { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(change) + "%"];
  });
  const chosen = rows.find(row => row.id === campaignId);
  const pair = chosen ? assetPairs[demo.findIndex(item => item.id === chosen.id)] : null;
  const related = pair ? pair.map(index => assets[index]) : [];
  const creativeRows = chosen ? related.map((asset, i) => ({
    asset, name: adVariants[i], unit: chosen.unit,
    spend: (split(Math.round(chosen.spend * 100), [.58, .42])[i] ?? 0) / 100,
    impressions: split(chosen.impressions, [.62, .38])[i] ?? 0,
    clicks: split(chosen.clicks, [.53, .47])[i] ?? 0,
    results: split(chosen.results, [.58, .42])[i] ?? 0,
  })) : [];
  const conversionRows = rows.filter(row => row.unit === conversion);
  const conversionTotal = sum(conversionRows.map(row => row.results));
  const conversionSpend = sum(conversionRows.map(row => row.spend));
  const conversionWeights = conversion === "Purchases"
    ? { ages: [.10, .39, .27, .14, .07, .03], placements: [.36, .17, .12, .26, .09] }
    : { ages: [.08, .27, .33, .19, .09, .04], placements: [.41, .21, .14, .15, .09] };
  const breakdownRows = (labels: string[], weights: number[]): BreakdownRow[] => {
    const counts = split(conversionTotal, weights);
    const cents = split(Math.round(conversionSpend * 100), weights);
    return labels.map((label, i) => {
      const count = counts[i] ?? 0;
      const cost = (cents[i] ?? 0) / 100;
      if (summaryMetric === "spend") return { label, value: cost, formatted: currency(cost) };
      if (summaryMetric === "cpa") return { label, value: count ? cost / count : null, formatted: count ? currency(cost / count) : "—" };
      if (summaryMetric === "share") {
        const ratio = conversionTotal ? 100 * count / conversionTotal : 0;
        return { label, value: ratio, formatted: ratio.toFixed(1) + "%" };
      }
      return { label, value: count, formatted: num.format(count) };
    });
  };
  const ageRows = breakdownRows(ageLabels, conversionWeights.ages);
  const placementRows = breakdownRows(placementLabels, conversionWeights.placements);
  const exportReport = async () => {
    setExporting(true);
    setExportError("");
    try {
      const { default: PptxGenJS } = await import("pptxgenjs");
      const deck = new PptxGenJS();
      deck.layout = "LAYOUT_WIDE";
      deck.title = "WhaleBuddy Meta Ads Report";
      deck.author = "WhaleBuddy";
      const accountLabel = account === "all" ? "ทุกบัญชี" : accounts[account as keyof typeof accounts];
      const rangeLabel = dateFrom + " ถึง " + dateTo;
      const baselineLabel = baseFrom + " ถึง " + baseTo;
      const addPage = (title: string, subtitle: string, data: string[][], widths: number[], previewLinks?: string[], deltaColor?: (delta: string, i: number) => string, note?: string) => {
        const slide = deck.addSlide();
        slide.background = { color: "F5F8FF" };
        slide.addText("WHALEBUDDY  /  META ADS", { x: .60, y: .35, w: 11.8, h: .25, color: "1D4ED8", fontSize: 10, bold: true });
        slide.addText(title, { x: .60, y: .78, w: 12, h: .55, color: "0F172A", fontFace: "Sarabun", fontSize: 27, bold: true });
        slide.addText(subtitle, { x: .60, y: 1.40, w: 12, h: .42, color: "475569", fontFace: "Sarabun", fontSize: 12 });
        const table = data.map((row, i) => row.map((text, j) => ({
          text, options: { ...(i > 0 && j === 0 && previewLinks?.[i - 1] ? { hyperlink: { url: previewLinks[i - 1] } } : {}),
            bold: i === 0 || Boolean(deltaColor && j === 3), color: i === 0 ? "FFFFFF" : deltaColor && j === 3 ? deltaColor(text,i-1) : "0F172A",
            fill: { color: i === 0 ? "1D4ED8" : i % 2 ? "FFFFFF" : "EEF4FF" } },
        })));
        slide.addTable(table, { x: .60, y: 2.02, colW: widths, autoPage: false, fontFace: "Sarabun",
          fontSize: 11, margin: .09, border: { type: "solid", color: "DBE6FD", pt: .55 } });
        if (note) slide.addText(note, { x: .60, y: 6.55, w: 12, h: .25, fontFace: "Sarabun", fontSize: 10, color: "485775" });
        slide.addText("ข้อมูลจำลอง · ยังไม่เชื่อม Meta MCP", { x: .60, y: 7.02, w: 11.9, h: .22, color: "64748B", fontFace: "Sarabun", fontSize: 9 });
      };
      const cover = deck.addSlide();
      cover.background = { color: "020438" };
      cover.addShape(deck.ShapeType.rect, { x: 9.25, y: 0, w: 4.08, h: 7.5, fill: { color: "0239E8" }, line: { color: "0239E8" } });
      const cp = (v: string, x: number, y: number, w: number, size: number, c = "FFFFFF") =>
        cover.addText(v, { x, y, w, h: .64, margin: 0, color: c, fontFace: "Sarabun", fontSize: size, bold: true });
      cp("WHALEBUDDY", .72, .62, 8.3, 18);
      cp("Facebook Ads Performance Report", .72, 1.72, 8.4, 30);
      cp("ช่วงรายงาน  " + rangeLabel, .72, 3.3, 8.4, 21);
      cp("ช่วงเปรียบเทียบ  " + baselineLabel, .72, 4.16, 8.4, 16, "B6CEFA");
      cp(accountLabel + "  /  ข้อมูลจำลอง", .72, 6.53, 8.4, 13, "B6CEFA");
      cp("FACEBOOK ADS", 9.6, .62, 3.3, 17);
      const compareColors = (delta: string) => {
        const tone=deltaTextTone(delta);return tone==="positive"?"137346":tone==="negative"?"B42635":"485775";
      };
      addPage("เทียบ " + comparisonRows.length + " KPI กับช่วงก่อนหน้า",
        rangeLabel + "  |  เทียบ " + baselineLabel + (!baselineAvailable || !availableDates ? "  |  ข้อมูลไม่ครบช่วง" : ""),
        [["KPI", "ช่วงที่เลือก", "ช่วงก่อนหน้า", "เปลี่ยนแปลง"], ...comparisonRows], [3.7, 2.6, 2.6, 3.1], undefined, compareColors,
        "เขียว = ดีขึ้น  /  แดง = แย่ลง  /  เทา = เป็นกลางหรือเทียบไม่ได้");
      const firstOfMonth = dateTo.slice(0, 7) + "-01";
      const monthCovered = firstOfMonth >= firstDate && dateTo <= lastDate;
      const monthDays = monthCovered ? days.filter(day => day.date >= firstOfMonth && day.date <= dateTo) : [];
      const monthRows = rowsFor(sum(monthDays.map(day => day.weight)));
      const monthStats = totals(monthRows);
      const countMetrics: MetricId[] = ["spend", "impressions", "clicks", "results"];
      const asDaily = (metric: MetricId, total: number, count: number) => {
        if (!count) return "—";
        return metric === "spend" ? currency(total / count) : num.format(Math.round(total / count));
      };
      const monthTable = comparisonMetrics.map(id => {
        const def = metricDefs.find(m => m.id === id)!;
        const normalized = countMetrics.includes(id);
        const a = availableDates && rows.length ? def.number(current) : null;
        const b = monthRows.length ? def.number(monthStats) : null;
        const av = a == null ? null : normalized ? a / shownDays.length : a;
        const bv = b == null ? null : normalized ? b / monthDays.length : b;
        const d = av != null && bv != null && bv !== 0 ? 100 * (av - bv) / bv : null;
        const direction = d == null ? "—" : (deltaTone(d,1)==="positive"?"▲ ":deltaTone(d,1)==="negative"?"▼ ":"= ") +
          new Intl.NumberFormat("th-TH", { maximumFractionDigits: 1, signDisplay: "exceptZero" }).format(d) + "%";
        return [def.label + (normalized ? " / วัน" : ""),
          a == null ? "—" : normalized ? asDaily(id,a,shownDays.length) : def.format(current),
          b == null ? "—" : normalized ? asDaily(id,b,monthDays.length) : def.format(monthStats), direction];
      });
      addPage("ช่วงที่เลือกเทียบกับภาพรวมเดือน", rangeLabel + "  |  เดือนถึงวันสิ้นสุด: " + firstOfMonth + " ถึง " + dateTo +
        (!monthCovered ? "  |  ข้อมูลเดือนยังไม่ครบ" : ""),
        [["KPI", "ช่วงที่เลือก", "เดือนถึงวันเลือก", "ต่างจากค่าเดือน"], ...monthTable], [3.7, 2.6, 2.6, 3.1], undefined, compareColors,
        "เทียบค่าเฉลี่ยต่อวันสำหรับยอดรวม และใช้อัตราจริงสำหรับ CTR / CPM / CPC / CPR");
      const funnel = deck.addSlide();
      funnel.background = { color: "FFFFFF" };
      const fText = (text: string, x: number, y: number, w: number, h: number, fontSize: number, color = "10234A", bold = false) =>
        funnel.addText(text, { x, y, w, h, margin: 0, color, fontFace: "Sarabun", fontSize, bold });
      fText("WHALEBUDDY  /  FACEBOOK ADS", .65, .40, 12, .28, 11, "1D4ED8", true);
      fText("ภาพรวมผลโฆษณาตาม Funnel", .65, .89, 12, .57, 30, "10234A", true);
      fText(accountLabel + "  |  " + rangeLabel + "  |  " + (objective === "all" ? "ทุก Objective" : objective),
        .65, 1.52, 12, .30, 13, "536583");
      funnel.background = { color: "F4F6FB" };
      fText("เส้นทางลูกค้า", .75, 1.92, 3, .28, 12, "0239E8", true);
      fText("ผลลัพธ์แต่ละช่วง", 4.24, 1.92, 8, .28, 12, "0239E8", true);
      const stages = [
        { label: "01  AWARENESS", desc: "การรับรู้", types: ["Awareness"], x: .75, w: 3.1, fill: "B6CEFA", ink: "020438" },
        { label: "02  CONSIDERATION", desc: "ความสนใจ", types: ["Traffic", "Engagement"], x: .95, w: 2.7, fill: "0239E8", ink: "FFFFFF" },
        { label: "03  CONVERSION", desc: "การเปลี่ยนเป็นลูกค้า", types: ["Leads", "Sales"], x: 1.12, w: 2.35, fill: "020438", ink: "FFFFFF" },
      ];
      stages.forEach((stage, i) => {
        const y = 2.30 + i * 1.35, x = stage.x;
        const group = rows.filter(row => stage.types.includes(row.objective));
        const metric = (unit: string) => {
          const found = group.filter(r => r.unit === unit);
          return found.length && (unit !== "Reach" || found.length === 1) ? num.format(sum(found.map(r => r.results))) : "—";
        };
        const pairs = [["ค่าแอด", group.length ? currency(sum(group.map(r => r.spend))) : "—"],
          ...(i === 0 ? [["Reach", metric("Reach")], ["Impressions", group.length ? num.format(sum(group.map(r => r.impressions))) : "—"]]
            : i === 1 ? [["Landing Page Views", metric("Landing Page Views")], ["Post Engagements", metric("Post Engagements")]]
            : [["Leads", metric("Leads")], ["Purchases", metric("Purchases")]])];
        funnel.addShape(deck.ShapeType.trapezoid, { x, y, w: stage.w, h: 1.17, rotate: 180, fill: { color: stage.fill }, line: { color: stage.fill } });
        fText(stage.label,x+.24,y+.32,stage.w-.47,.24,11,stage.ink,true);
        fText(stage.desc,x+.24,y+.64,stage.w-.47,.27,11,stage.ink);
        funnel.addShape(deck.ShapeType.roundRect, { x: 4.22, y, w: 8.35, h: 1.17, fill: { color: "FFFFFF" }, line: { color: "FFFFFF" } });
        pairs.forEach(([k,v],j) => {
          fText(k ?? "",4.48+j*2.68,y+.21,2.58,.26,10,"485775",true);
          fText(v ?? "—",4.48+j*2.68,y+.54,2.58,.38,21,"020438",true);
        });
      });
      fText("ข้อมูลจำลอง  /  กรวยแสดงลำดับเป้าหมาย ไม่ใช่อัตราเปลี่ยนผ่านของคนกลุ่มเดียวกัน",
        .65, 6.92, 12, .25, 10, "536583");
      if (rows.length) addPage("Campaign Performance", accountLabel + " | " + rangeLabel,
        [["แคมเปญ", "บัญชี", ...selectedMetrics.map(metric => metric.label), ...(metrics.includes("results") ? [] : ["ผลลัพธ์"])],
        ...rows.map(row => [row.name, accounts[row.account as keyof typeof accounts],
          ...selectedMetrics.map(metric => metric.format(row)), ...(metrics.includes("results") ? [] : [num.format(row.results) + " " + row.unit])])],
        [3.1, 1.8, ...selectedMetrics.map(() => (metrics.includes("results") ? 7.1 : 5.3) / selectedMetrics.length), ...(metrics.includes("results") ? [] : [1.8])]);
      const reportAds = (chosen ? [chosen] : rows).flatMap(row => {
        const pair = assetPairs[demo.findIndex(item => item.id === row.id)] ?? [];
        const spends = split(Math.round(row.spend * 100), [.58, .42]);
        const look = split(row.impressions, [.62, .38]);
        const results = split(row.results, [.58, .42]);
        return pair.map((assetIndex, i) => ({
          impressions: look[i] ?? 0,
          preview: window.location.origin + "/meta?preview=" + encodeURIComponent(assets[assetIndex].id),
          cells: ["↗ Ad Preview", row.name + " / " + adVariants[i], assets[assetIndex].name, currency((spends[i] ?? 0) / 100),
            num.format(results[i] ?? 0) + " " + row.unit, results[i] ? currency((spends[i] ?? 0) / 100 / results[i]) : "—"],
        }));
      });
      if (reportAds.length) {
        const ranked = [...reportAds].sort((a,b)=>b.impressions-a.impressions)
          .filter((entry, i, sorted) => sorted.findIndex(candidate => candidate.preview === entry.preview) === i).slice(0,3);
        const slide = deck.addSlide();
        slide.background = { color: "F4F6FB" };
        slide.addText("Creative Breakdown", { x: .65, y: .67, w: 12, h: .58, fontFace:"Sarabun", fontSize: 29, bold: true, color:"020438" });
        slide.addText(rangeLabel + "  |  Top 3 ครีเอทีฟไม่ซ้ำ ตาม Impressions ของแอด", { x: .65, y: 1.30, w: 12, h: .40, fontFace:"Sarabun", fontSize: 13, color:"485775" });
        ranked.forEach((entry,i) => {
          const x = .65+i*4.08;
          slide.addShape(deck.ShapeType.roundRect,{ x,y:1.95,w:3.82,h:4.4,fill:{color:"FFFFFF"},line:{color:"DCE5F7"} });
          const t=(v:string,y:number,size:number,c="020438",bold=false,url?:string) =>
            slide.addText(v,{x:x+.20,y,w:3.4,h:.52,margin:0,fontFace:"Sarabun",fontSize:size,color:c,bold,fit:"shrink",...(url?{hyperlink:{url}}:{})});
          t("0"+(i+1),2.16,17,"0239E8",true);
          t(entry.cells[1] ?? "",2.85,15,"020438",true);
          t(entry.cells[2] ?? "",3.37,11,"485775");
          t(num.format(entry.impressions)+" Impressions",4.11,19,"020438",true);
          t("ค่าแอด "+entry.cells[3]+"  |  "+entry.cells[4],4.70,11,"485775");
          t("↗ Ad Preview",5.45,13,"0239E8",true,entry.preview);
        });
        slide.addText("ข้อมูลจำลอง  /  ลิงก์พรีวิวเปิดบนเว็บทดสอบใน Mac เครื่องนี้",{x:.65,y:6.94,w:12,h:.27,color:"485775",fontFace:"Sarabun",fontSize:9});
      }
      if (account !== "all" && (conversionTotal || conversionSpend)) {
        addPage("Conversion แยกช่วงอายุ", accountLabel + " | " + rangeLabel + " | " + conversion,
          [["ช่วงอายุ", summaryOptions[summaryMetric]], ...ageRows.map(row => [row.label, row.formatted])], [6, 6]);
        addPage("Conversion แยก Placement", accountLabel + " | " + rangeLabel + " | " + conversion,
          [["Placement", summaryOptions[summaryMetric]], ...placementRows.map(row => [row.label, row.formatted])], [6, 6]);
      }
      await deck.writeFile({ fileName: "WhaleBuddy-Meta-" + dateFrom + "_" + dateTo + ".pptx", compression: true });
    } catch { setExportError("ส่งออกไม่สำเร็จ กรุณาลองใหม่"); }
    finally { setExporting(false); }
  };
  const previewId = new URLSearchParams(window.location.search).get("preview");
  const preview = assets.find(asset => asset.id === previewId);
  if (preview) return <main className="mx-auto max-w-lg space-y-4 p-5 sm:p-8">
    <a className="text-sm font-semibold text-blue-700" href="/meta">← กลับไปหน้า Meta Ads</a>
    <h1 className="text-2xl font-bold">พรีวิว Creative ตัวอย่าง</h1>
    <p className="text-sm text-muted-foreground">ภาพประกอบในตัวทดสอบ ไม่ใช่พรีวิวจาก Facebook หรือ Instagram</p>
    <AssetArtwork asset={preview} />
    <p className="break-all text-sm"><strong>{preview.name}</strong> · {preview.type} · {preview.format}</p>
  </main>;
  return <div className="wb-performance"><div className="wb-performance-inner">
    <section className="wb-hero flex-wrap">
      <div><div className="mb-2 text-xs font-bold tracking-widest text-blue-200">WHALEBUDDY · META</div><h1>Meta Ads</h1><p>ภาพรวมแคมเปญ Facebook และ Instagram แยกจากข้อมูล TikTok</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-white/15 px-3 py-1.5 text-sm">ข้อมูลจำลอง · ยังไม่เชื่อม Meta MCP</span>
        <button type="button" disabled={exporting || invalidDates || !availableDates || (compare && invalidBase)}
          className="rounded-lg bg-white px-4 py-2 text-sm font-bold text-blue-800 disabled:opacity-50"
          onClick={exportReport}>{exporting ? "กำลังส่งออก…" : "Export PowerPoint"}</button>
        {exportError && <span role="alert" className="text-sm text-white">{exportError}</span>}
      </div>
    </section>
    <section className="rounded-2xl border border-border bg-white p-4 shadow-sm sm:p-5" aria-label="ตัวกรอง Meta Ads">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-base font-bold">ตัวกรองรายงาน</h2><p className="text-sm text-muted-foreground">เลือกบัญชีและช่วงวันที่ที่อยากดู</p></div>
        <DateRangePicker reportMode maxDays={90} dateFrom={dateFrom} dateTo={dateTo} onChange={applyDates} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">บัญชีโฆษณา
          <select className={filterField} value={account} onChange={e => setAccount(e.target.value)}>
            <option value="all">ทุกบัญชี</option>{Object.entries(accounts).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm font-semibold">เป้าหมายแคมเปญ
          <select className={filterField} value={objective} onChange={e => setObjective(e.target.value)}>
            <option value="all">ทุก Objective</option>{objectives.map(item => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">ข้อมูลจำลองมี {dayLabel(firstDate)} ถึง {dayLabel(lastDate)} 2569{!availableDates && " · แสดงเฉพาะวันที่มีข้อมูลในช่วงที่เลือก"}</p>
      <div className="mt-4 border-t border-border pt-3">
        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={compare} onChange={event => setCompare(event.target.checked)} />เปรียบเทียบช่วงวันที่
        </label>
        {compare && <label className="mt-2 flex w-fit items-center gap-2 text-sm">
          <input type="checkbox" checked={manualBase} onChange={event => {
            const next = event.target.checked;
            if (next && autoFrom && autoTo) { setBaseFrom(autoFrom); setBaseTo(autoTo); }
            setManualBase(next);
          }} />เลือกช่วงเปรียบเทียบเอง
        </label>}
        {compare && manualBase && <div className="mt-3 grid gap-3 sm:max-w-md sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">ช่วงเทียบ: วันเริ่มต้น
            <input type="date" value={baseFrom} onInput={event => setBaseFrom(event.currentTarget.value)} className={filterField} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">ช่วงเทียบ: วันสิ้นสุด
            <input type="date" value={baseTo} onInput={event => setBaseTo(event.currentTarget.value)} className={filterField} />
          </label>
        </div>}
      </div>
      {compare && invalidBase && <p role="alert" className="mt-2 text-sm text-red-700">กรุณาเลือกวันเริ่มและวันสิ้นสุดของช่วงเปรียบเทียบให้ถูกต้อง</p>}
      {invalidDates && <p role="alert" className="mt-2 text-sm text-red-700">กรุณาเลือกวันเริ่มต้นและวันสิ้นสุดให้ถูกต้อง</p>}
    </section>
    {compare && !invalidBase && !invalidDates && <section className="rounded-xl border border-border bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-lg font-bold">เปรียบเทียบสองช่วงวันที่</h2>
        <MetricPicker label="เลือก KPI เปรียบเทียบ" current={comparisonMetrics} change={setComparisonMetrics} limit={3} reset={comparisonDefaults} />
      </div>
      <p className="text-sm text-muted-foreground">ช่วงหลัก {dayLabel(dateFrom)}–{dayLabel(dateTo)} · ช่วงเทียบ {dayLabel(baseFrom)}–{dayLabel(baseTo)}{(!baselineAvailable || !availableDates) && " · ข้อมูลจำลองไม่ครบช่วง"}</p>
      <div className="mt-3 overflow-x-auto"><table aria-label="ผลเปรียบเทียบช่วงวันที่" className="w-full min-w-[29rem] text-left text-sm">
        <thead className="bg-blue-50"><tr>{["เมตริก", "ช่วงหลัก", "ช่วงเทียบ", "เปลี่ยนแปลง"].map(label => <th className="p-3" key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{comparisonRows.map(([label, ...values]) => <tr key={label} className="border-t border-border"><th className="p-3" scope="row">{label}</th>
          {values.map((value, i) => <td key={i} className={"p-3 tabular"+(i===2?" font-semibold "+(deltaTextTone(value)==="positive"?"text-success":deltaTextTone(value)==="negative"?"text-destructive":"text-muted-foreground"):"")}>{value}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="mt-2 text-xs text-muted-foreground">{manualBase ? "เทียบช่วงที่เลือกเอง · สองช่วงอาจมีจำนวนวันไม่เท่ากัน" : "เทียบกับช่วงก่อนหน้าที่ติดกันและมีจำนวนวันเท่ากัน"}</p>
    </section>}
    <nav aria-label="มุมมองรายงาน Meta" className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={screen === "campaigns"} onClick={() => setScreen("campaigns")}
        className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white">แคมเปญ</button>
      <button type="button" aria-pressed={screen === "summary"} onClick={() => setScreen("summary")}
        className="rounded-lg border border-border bg-white px-4 py-2 text-sm font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white">สรุปรายบัญชี</button>
    </nav>
    {screen === "summary" ? <section className="space-y-4 rounded-2xl border border-border bg-slate-50 p-4 sm:p-5">
      <div><h2 className="text-lg font-bold">Conversion ตามอายุและตำแหน่งโฆษณา</h2><p className="text-sm text-muted-foreground">อิงบัญชี วันที่ และเป้าหมายที่เลือกด้านบน</p></div>
      {account === "all" ? <p className="rounded-xl border border-border bg-white p-4 text-sm">เลือกบัญชีโฆษณาหนึ่งบัญชีเพื่อดูรายละเอียด Conversion</p> : <>
        <div className="grid max-w-lg gap-3 sm:grid-cols-2"><label className="flex flex-col gap-1 text-sm font-semibold">ประเภท Conversion
          <select className={filterField} value={conversion} onChange={event => setConversion(event.target.value)}>
            <option value="Purchases">Purchases</option><option value="Leads">Leads</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">เมตริกสรุปรายบัญชี
          <select className={filterField} value={summaryMetric} onChange={event => setSummaryMetric(event.target.value as SummaryMetric)}>
            {Object.entries(summaryOptions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label></div>
        {(conversionTotal || conversionSpend) ? <>
          <p className="text-sm"><strong className="text-xl">{num.format(conversionTotal)}</strong> {conversion} · ข้อมูลจำลอง</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Breakdown title="ตามช่วงอายุ" rows={ageRows} />
            <Breakdown title="ตาม Placement" rows={placementRows} />
          </div>
          <p className="text-xs text-muted-foreground">ทั้งสองกราฟเป็นข้อมูลชุดเดียวกันแยกคนละมุมมอง ไม่ต้องนำยอดมาบวกกัน</p>
        </> : <p className="rounded-xl border border-border bg-white p-4 text-sm">ไม่พบ Conversion ประเภทนี้ตามตัวกรองที่เลือก</p>}
      </>}
    </section> : <>
    <section className="space-y-3" aria-label="เมตริกหลัก">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold">ภาพรวมผลโฆษณา</h2><p className="text-sm text-muted-foreground">เมตริกที่เลือกจะแสดงในการ์ดและตารางด้านล่าง</p></div>
        <MetricPicker label="เลือกเมตริก" current={metrics} change={applyMetrics} />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {selectedMetrics.map(metric => <div key={metric.id} className="rounded-xl border border-border bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"><span className="rounded-lg bg-blue-50 p-2 text-blue-700"><metric.icon size={16} aria-hidden /></span>{metric.label}</div>
          <div className="tabular mt-2 text-2xl font-bold text-foreground">{rows.length ? metric.format(current) : "—"}</div>
        </div>)}
      </div>
      {mixedResults && (metrics.includes("cpr") || metrics.includes("results")) && <p className="text-xs text-muted-foreground">Results และ Cost per Result รวมได้เฉพาะผลลัพธ์ประเภทเดียวกัน ลองเลือกเป้าหมายแคมเปญเดียว</p>}
    </section>
    <section className="rounded-xl border border-border bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold">ผลรายวัน · {chartDefinition.label}</h2><p className="mt-1 text-sm text-muted-foreground">ตามบัญชี ช่วงวันที่ และเป้าหมายที่เลือก</p></div>
        <label className="flex min-w-40 flex-col gap-1 text-sm font-semibold">เมตริกกราฟ
          <select className={filterField} value={chartMetric} onChange={event => setChartMetric(event.target.value as MetricId)}>
            {metricDefs.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </label>
      </div>
      {(chartMetric === "cpr" || chartMetric === "results") && mixedResults ? <p className="mt-5 text-sm text-muted-foreground">เลือกเป้าหมายเดียวเพื่อดู {chartDefinition.label} รายวัน</p> : rows.length > 0 ? <>
        <div className="mt-5 flex h-36 items-end gap-1.5 border-b border-border px-1 sm:gap-2.5" role="img" aria-label={"กราฟรายวัน " + chartDefinition.label}>
          {chartDays.map(day => <div key={day.date} title={dayLabel(day.date) + " · " + day.formatted}
            className="min-w-0 flex-1 rounded-t-md bg-primary/80" style={{ height: (chartPeak ? (day.value ?? 0) / chartPeak * 95 : 0) + "%" }} />)}
        </div>
        <div className="mt-2 flex justify-between text-sm text-muted-foreground">
          <span>{dayLabel(shownDays[0]!.date)}</span>{shownDays.length > 2 && <span>{dayLabel(shownDays[Math.floor(shownDays.length / 2)]!.date)}</span>}
          {shownDays.length > 1 && <span>{dayLabel(shownDays[shownDays.length - 1]!.date)}</span>}
        </div>
      </> : <p className="mt-5 text-sm text-muted-foreground">ไม่มีข้อมูลตามตัวกรองที่เลือก</p>}
    </section>
    <section className="overflow-hidden rounded-xl border border-border bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div><h2 className="text-lg font-bold">Campaign Performance</h2><p className="mt-1 text-sm text-muted-foreground">Results และ Cost per Result ใช้หน่วยตาม Objective ของแต่ละแคมเปญ</p></div>
        <MetricPicker label="เลือกเมตริกแคมเปญ" current={metrics} change={applyMetrics} />
      </div>
      <div className="overflow-x-auto"><table aria-label="แคมเปญ Meta จำลอง" className="w-full min-w-[46rem] text-left text-sm">
        <thead className="bg-muted"><tr>{["แคมเปญ", "บัญชี", "Objective", ...selectedMetrics.map(metric => metric.label), ...(metrics.includes("results") ? [] : ["Results"])].map(col => <th key={col} scope="col" className="px-4 py-3 font-semibold">{col}</th>)}</tr></thead>
        <tbody>{rows.length === 0 && <tr><td colSpan={4 + selectedMetrics.length} className="px-4 py-5 text-muted-foreground">ไม่พบแคมเปญตามตัวกรองที่เลือก</td></tr>}{rows.map(r => <tr key={r.name} className="border-t border-border">
          <th scope="row" className="px-4 py-3 font-semibold"><button type="button" aria-expanded={campaignId === r.id} className="text-left font-semibold text-blue-700 hover:underline"
            onClick={() => { setCampaignId(campaignId === r.id ? null : r.id); setDetailTab("assets"); }}>{r.name}</button></th><td className="px-4 py-3">{accounts[r.account as keyof typeof accounts]}</td><td className="px-4 py-3">{r.objective}</td>{selectedMetrics.map(metric => <td key={metric.id} className="tabular px-4 py-3">{metric.format(r)}</td>)}
          {!metrics.includes("results") && <td className="tabular px-4 py-3">{num.format(r.results)} <span className="block text-xs text-muted-foreground">{r.unit}</span></td>}
        </tr>)}</tbody>
      </table></div>
    </section>
    {chosen && <section className="space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><span className="text-xs font-semibold text-blue-700">CREATIVE BREAKDOWN · ข้อมูลจำลอง</span><h2 className="text-xl font-bold">{chosen.name}</h2></div>
        <button type="button" className="text-sm font-semibold text-blue-700" onClick={() => setCampaignId(null)}>ปิดรายละเอียด</button>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex gap-2" aria-label="รายละเอียดแคมเปญ">
          <button type="button" aria-pressed={detailTab === "assets"} onClick={() => setDetailTab("assets")} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white">Assets</button>
          <button type="button" aria-pressed={detailTab === "ads"} onClick={() => setDetailTab("ads")} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold aria-pressed:bg-blue-700 aria-pressed:text-white">Ads</button>
        </div>
        <details className="relative">
          <summary className="cursor-pointer rounded-lg border border-border bg-white px-3 py-2 text-sm font-semibold shadow-sm">เลือกเมตริก Creative ({creativeMetrics.length})</summary>
          <div className="absolute right-0 z-10 mt-2 w-56 space-y-1 rounded-xl border border-border bg-white p-3 shadow-lg">
            {metricDefs.map(metric => <label key={metric.id} className="flex cursor-pointer items-center gap-2 rounded-md p-2 text-sm hover:bg-muted">
              <input type="checkbox" checked={creativeMetrics.includes(metric.id)} disabled={creativeMetrics.length === 1 && creativeMetrics.includes(metric.id)}
                onChange={event => setCreativeColumns(event.target.checked ? [...creativeMetrics, metric.id] : creativeMetrics.filter(id => id !== metric.id))} />{metric.label}
            </label>)}
            <button type="button" className="px-2 py-1.5 text-sm font-semibold text-blue-700" onClick={() => setCreativeColumns(defaults)}>คืนค่าเมตริก Creative</button>
          </div>
        </details>
      </div>
      {detailTab === "ads" ? <div className="overflow-x-auto">
        <table aria-label="Ads ในแคมเปญ" className="w-full min-w-[46rem] text-left text-sm">
          <thead className="bg-muted"><tr>{["Creative Preview", "ชื่อโฆษณา", "Asset", ...creativeColumns.map(metric => metric.label), ...(creativeMetrics.includes("results") ? [] : ["ผลลัพธ์"])].map(label => <th className="p-3" key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{creativeRows.map(row => <tr key={row.asset.id} className="border-t border-border">
            <td className="p-3"><a className="font-semibold text-blue-700 underline" href={"/meta?preview=" + row.asset.id}
              target="_blank" rel="noopener noreferrer" aria-label={"เปิดพรีวิวตัวอย่าง " + row.name}>เปิดพรีวิวตัวอย่าง ↗</a></td>
            <th scope="row" className="p-3">{row.name}</th><td className="p-3">{row.asset.name}</td>
            {creativeColumns.map(metric => <td key={metric.id} className="p-3 tabular">{metric.format(row)}</td>)}
            {!creativeMetrics.includes("results") && <td className="p-3">{num.format(row.results)} {chosen.unit}</td>}
          </tr>)}</tbody>
        </table>
      </div> : <div className="grid gap-3 sm:grid-cols-2">
        {creativeRows.map(row => <article key={row.asset.id} className="min-w-0 space-y-2 rounded-xl border border-border p-3">
          <AssetArtwork asset={row.asset} /><h3 className="break-all text-sm font-semibold">{row.asset.name}</h3>
          <p className="text-sm text-muted-foreground">{row.asset.type} · {row.asset.format}</p>
          <dl className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-sm">
            {creativeColumns.map(metric => <div key={metric.id}><dt className="text-muted-foreground">{metric.label}</dt><dd className="font-semibold tabular">{metric.format(row)}</dd></div>)}
          </dl>
        </article>)}
      </div>}
    </section>}
    </>}
  </div></div>;
}

