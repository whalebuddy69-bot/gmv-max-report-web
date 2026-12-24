import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, ChartNoAxesCombined,
  CircleAlert, CircleDollarSign, Download, ExternalLink, Eye, GripVertical, MousePointer2, Package, Radio, RefreshCw, ShoppingCart, Users, Wallet,
} from "lucide-react";
import {
  CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  DEFAULT_ADS_COMPARISON_BASIS, fetchAccountSummary, fetchAdsAdvertisedVideos, fetchAdsCampaigns, fetchAdsCampaignStatuses, adsCampaignStatusLimit, type AdsCampaignStatus, fetchAdsCreatives, fetchPublicCreativeCover, type StaticCreativeCover, fetchProductCampaigns, fetchProductCampaignCreatives, fetchProductRepresentativeCovers,
  fetchPerformanceAccount, fetchPerformanceAccounts, fetchPerformanceReport, fetchPerformanceStores,
  fetchProductRankings, type CreativeMaterial, type DateRange, type MetricValues, type PerformanceFilters,
  type PerformanceReport, type RankEntry, type Section,type AdsComparisonBasis,
} from "@/api/performance";
import { useAuthStore } from "@/store/authStore";
import { ApiError } from "@/api/client";
import { lazy, Suspense } from "react";
import { BulkReportExport } from "@/components/report/BulkReportExport";
import { WeeklyPowerPointExport } from "@/components/report/WeeklyPowerPointExport";
import { sourceRoi } from "@/lib/sourceRoi";
import { deltaTone } from "@/lib/deltaTone";
import { salesSourceBreakdown } from "@/lib/salesSourceBreakdown";
import { downloadOverviewPng } from "@/lib/overviewPng";
import { productSpendChart } from "@/lib/productSpendChart";
import { funnelStage } from "@/lib/reportFunnel";
import { buildSpendTrend, costPerSkuOrder } from "@/lib/tiktokSpendTrend";
import { CreatorDeliveryFunnel } from "@/components/report/CreatorDeliveryFunnel";
import { CreativeAuthorizationPanel } from "@/components/report/CreativeAuthorizationPanel";
import { CreatorTierPanel } from "@/components/report/CreatorTierPanel";
import { campaignMetricOptions, campaignMetricDefaults, readCampaignMetrics, reorderMetricColumns, withCampaignRates, type CampaignMetric } from "@/lib/campaignMetrics";
import { LiveCampaignPerformance } from "@/components/report/LiveCampaignPerformance";
import { DateRangePicker } from "@/components/shared/DateRangePicker";
import "./performance.css";

function CreativeStaticCover({advertiserId,postId,cover,name,adsLoading}:{advertiserId:string;postId?:string|null;cover?:StaticCreativeCover|null;name:string;adsLoading:boolean}){
  const image=useQuery({queryKey:["performance","creative-public-cover",advertiserId,postId],queryFn:({signal})=>fetchPublicCreativeCover(advertiserId,postId!,signal),enabled:!cover&&!!postId&&/^\d{16,22}$/.test(postId),staleTime:3*60_000,gcTime:60*60_000,retry:false,refetchOnWindowFocus:false});
  const actual=cover??image.data?.cover;
  const loading=!actual&&(image.isFetching||adsLoading);
  return actual?<img loading="lazy" alt={"ภาพปก "+name} width={120} height={180} src={`data:${actual.mime};base64,${actual.base64}`}/>:<div className="wb-creative-placeholder" aria-label={loading?"กำลังโหลดภาพปก":"ยังไม่มีภาพปก"}>{loading?"กำลังโหลดภาพปก…":"TikTok ไม่ส่งภาพปก"}</div>;
}
const LiveDailyReport = lazy(() => import("@/components/report/LiveDailyReport").then(module => ({ default: module.LiveDailyReport })));
type View = "overview" | Section;
const sources = [
  { id: "ads", title: "Ads Manager", icon: ChartNoAxesCombined },
  { id: "product", title: "Product GMV Max", icon: Package },
  { id: "live", title: "LIVE GMV Max", icon: Radio },
] as const;
const tabs = [{ id: "overview", title: "Overview", icon: Activity }, ...sources] as const;

const metrics = {
  adsSpend: { label: "Ads Manager Cost", format: "money", icon: Wallet },
  spend: { label: "ยอดใช้จ่าย", format: "money", icon: Wallet },
  impressions: { label: "Impressions", format: "count", icon: Eye },
  clicks: { label: "Clicks", format: "count", icon: MousePointer2 },
  conversions: { label: "Conversions", format: "count", icon: Activity },
  purchase: { label: "Purchase (Shop)", format: "count", icon: ShoppingCart },
  revenue: { label: "Revenue (Shop)", format: "money", icon: CircleDollarSign },
  roas: { label: "ROAS (Shop)", format: "ratio", icon: ChartNoAxesCombined },
  costPerConversion: { label: "Cost / Conversion", format: "money", icon: CircleDollarSign },
  costPerPurchase: { label: "Cost per Purchase", format: "money", icon: CircleDollarSign },
  reach: { label: "Reach", format: "count", icon: Eye },
  cpm: { label: "CPM", format: "money", icon: CircleDollarSign },
  videoViews: { label: "Video Views", format: "count", icon: Eye },
  views2s: { label: "Views 2s", format: "count", icon: Eye },
  views6s: { label: "Views 6s", format: "count", icon: Eye },
  completedViews: { label: "ดูจบ 100%", format: "count", icon: Eye },
  ctr: { label: "CTR", format: "percent", icon: MousePointer2 },
  cpc: { label: "CPC", format: "money", icon: CircleDollarSign },
  videosAdvertised: { label: "Videos Advertised", format: "count", icon: Eye },
  frequency: { label: "Frequency", format: "ratio", icon: Eye },
  costPer1000Reached: { label: "Cost / 1,000 Reach", format: "money", icon: CircleDollarSign },
  costPerVideoView: { label: "Cost / Video View", format: "unitCost", icon: CircleDollarSign },
  costPer6sView: { label: "Cost / 6s View", format: "unitCost", icon: CircleDollarSign },
  completionRate: { label: "Video Completion Rate", format: "percent", icon: Eye },
  view6sRate: { label: "6s View Rate", format: "percent", icon: Eye },
  gmv: { label: "ยอดขาย (GMV)", format: "money", icon: CircleDollarSign },
  orders: { label: "ออเดอร์ (SKU)", format: "count", icon: ShoppingCart },
  roi: { label: "ROI", format: "ratio", icon: ChartNoAxesCombined },
  adConversionRate: { label:"Conversion Rate (Paid)",format:"percent",icon:ChartNoAxesCombined },
  liveViews: { label: "LIVE Views", format: "count", icon: Eye },
} as const;
type Metric = keyof typeof metrics;

const sectionMetrics: Record<Section, readonly Metric[]> = {
  ads: ["spend", "impressions", "clicks", "conversions", "ctr", "cpc"],
  product: ["gmv", "spend", "orders", "roi"],
  live: ["gmv", "spend", "orders", "roi", "liveViews"],
};
const dayMs = 86_400_000;
const maxPerformanceDays = 90;
const refreshedEvery = 60_000;
const integer = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const roasDecimal=new Intl.NumberFormat("th-TH",{maximumFractionDigits:3});
const compact = new Intl.NumberFormat("th-TH", { notation: "compact", maximumFractionDigits: 1 });
const timeFormat = new Intl.DateTimeFormat("th-TH", {
  hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Bangkok", hourCycle: "h23",
});
const formatDay = new Intl.DateTimeFormat("th-TH-u-ca-gregory", { day: "numeric", month: "short", timeZone: "UTC" });

function shiftDate(date: string, amount: number) {
  return new Date(Date.parse(date) + amount * dayMs).toISOString().slice(0, 10);
}
function daysIn(range: DateRange) {
  return (Date.parse(range.to) - Date.parse(range.from)) / dayMs + 1;
}
function validRange(range: DateRange) {
  const count = daysIn(range);
  return Number.isInteger(count) && count >= 1 && count <= maxPerformanceDays;
}
function priorPeriod(range: DateRange): DateRange {
  const count = daysIn(range);
  return { from: shiftDate(range.from, -count), to: shiftDate(range.from, -1) };
}
function initialRanges() {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(new Date());
  const current = { from: shiftDate(today, -6), to: today };
  return { current, comparison: priorPeriod(current) };
}
function display(metric: Metric, value: number | null | undefined, currency: string | null) {
  if (value === null || value === undefined) return "—";
  switch (metrics[metric].format) {
    case "money":
      return currency
        ? new Intl.NumberFormat("th-TH", { style: "currency", currency, maximumFractionDigits: 2 }).format(value)
        : decimal.format(value);
    case "unitCost":
      return new Intl.NumberFormat("th-TH", currency
        ? { style: "currency", currency, maximumFractionDigits: 4 }
        : { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value);
    case "ratio": return `${(metric==="roas"?roasDecimal:decimal).format(value)}×`;
    case "percent": return `${decimal.format(value)}%`;
    case "count": return integer.format(value);
  }
}

function Delta({ now, before }:  { now?: number | null; before?: number | null; metric: Metric }) {
  if (now == null || before == null) return <span className="wb-delta-neutral">ไม่มีข้อมูลเทียบ</span>;
  if (before === 0) return <span className="wb-delta-neutral">{now === 0 ? "ไม่เปลี่ยนแปลง" : "ฐานเปรียบเทียบเป็น 0"}</span>;
  const percent = (now - before) / Math.abs(before) * 100;
  if (deltaTone(percent)==="neutral") return <span className="wb-delta-neutral">ไม่เปลี่ยนแปลง</span>;
  const Icon = percent > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`wb-delta ${percent>0?"wb-positive":"wb-negative"}`}>
      <Icon size={14} aria-hidden /> {percent > 0 ? "+" : "−"}{decimal.format(Math.abs(percent))}%
    </span>
  );
}

function StateMessage({ message, error }: { message: string; error?: boolean }) {
  return <div className="wb-message" role={error ? "alert" : "status"}>
    {error ? <CircleAlert size={19} aria-hidden /> : <Activity size={19} aria-hidden />}
    <span>{message}</span>
  </div>;
}
function errorText(error: unknown) {
  return error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ";
}

function useSectionReport(section: Section, filters: PerformanceFilters, includeLiveViews = false, enabled = true,includeAdsCommerce=false,adsCampaignIds?:string[]) {
  const storeId = section === "ads" ? "" : filters.storeId;
  return useQuery({
    queryKey: ["performance", "report", section, filters.advertiserId, storeId, filters.current, filters.comparison, includeLiveViews,...(section==="ads"&&includeAdsCommerce?["shop-commerce"]:[]),...(section==="ads"&&adsCampaignIds?["same-campaigns",adsCampaignIds]:[])],
    queryFn: ({ signal }) => fetchPerformanceReport(filters, section, signal, includeLiveViews,false,includeAdsCommerce,adsCampaignIds),
    enabled: enabled && Boolean(filters.advertiserId && (section === "ads" || storeId)),
    staleTime: 20_000, refetchInterval: refreshedEvery, retry: false,
  });
}

function MetricValue({ metric, values, previous, currency }: {
  metric: Metric; values?: MetricValues; previous?: MetricValues; currency: string | null;
}) {
  return <>
    <span className="wb-metric-name">{metrics[metric].label}</span>
    <strong className="wb-metric-value">{display(metric, values?.[metric], currency)}</strong>
    <Delta metric={metric} now={values?.[metric]} before={previous?.[metric]} />
  </>;
}

function useOverviewAccountSummary(filters:PerformanceFilters,basis:AdsComparisonBasis,enabled=true){
  return useQuery({queryKey:["performance","account-summary",filters.advertiserId,filters.current,filters.comparison,basis],
    queryFn:({signal})=>fetchAccountSummary(filters,signal,basis),enabled:enabled&&!!filters.advertiserId,staleTime:45_000,refetchInterval:refreshedEvery,
    retry:(failures,error)=>failures<1&&error instanceof ApiError&&["UPSTREAM_DOWN","SERVICE_UNREACHABLE"].includes(error.code),retryDelay:2500});
}
function OverviewCard({ section, filters, currency, open,basis }: {
  section: Section; filters: PerformanceFilters; currency: string | null; open: () => void;basis:AdsComparisonBasis;
}) {
  const source = sources.find(item => item.id === section)!;
  const shopQuery = useSectionReport(section, filters,false,section!=="ads");
  const accountQuery=useOverviewAccountSummary(filters,basis,section==="ads");
  const account=accountQuery.data?.adsComparisonBasis===basis?accountQuery.data:undefined;
  // Use exactly the same Ads period totals as the upper account summary, not a second all-account report.
  const result=section==="ads"?(account?{current:{totals:account.current.adsMetrics??{},sourceRoiComplete:undefined},comparison:{totals:account.comparison.adsMetrics??{},sourceRoiComplete:undefined},fetchedAt:account.fetchedAt}:undefined):shopQuery.data;
  const error=section==="ads"?accountQuery.error:shopQuery.error;
  const isError=section==="ads"?accountQuery.isError||!!accountQuery.data&&!account:shopQuery.isError;
  const currencyLabel = currency ? ` · ${currency}` : "";
  const enabled = Boolean(filters.advertiserId && (section === "ads" || filters.storeId));
  return (
    <article className="wb-panel wb-overview-card">
      <div className="wb-source-title">
        <span className={`wb-source-icon wb-source-${section}`}><source.icon size={21} aria-hidden /></span>
        <div><h3>{source.title}</h3><p>{section === "ads" ? "รายงานโฆษณา" : "รายงาน TikTok Shop"}{currencyLabel}</p></div>
      </div>
      {section==="ads"&&<small className="wb-snapshot">{basis==="current-campaigns"?"เทียบชุดแคมเปญเดียวกัน":"ข้อมูลย้อนหลังทั้งบัญชี"}{basis==="current-campaigns"&&account?.adsCohortCount!=null?` · ${account.adsCohortCount} แคมเปญ`:""}</small>}
      {result ? <>
        <div className="wb-overview-metrics">
          {sectionMetrics[section].slice(0, section==="ads"?3:4).map(metric => <div key={metric}>
            <MetricValue metric={metric} values={section==="ads"?result.current.totals:{...result.current.totals,roi:sourceRoi(result.current.totals,result.current.sourceRoiComplete===true)}} previous={section==="ads"?result.comparison.totals:{...result.comparison.totals,roi:sourceRoi(result.comparison.totals,result.comparison.sourceRoiComplete===true)}} currency={currency} />
          </div>)}
        </div>
        {section==="ads"&&account&&(!account.current.coverage.ads||!account.comparison.coverage.ads)&&<p className="wb-snapshot">รายงาน Ads บางช่วงยังยืนยันไม่ได้ · — ไม่ใช่ยอดศูนย์</p>}
        {section!=="ads"&&result.current.sourceRoiComplete!==true&&<small className="wb-snapshot">ROI แสดงเมื่อข้อมูล Cost/GMV ครบเท่านั้น</small>}
        {isError
          ? <p className="wb-refresh-error" role="alert">รีเฟรชไม่สำเร็จ · {errorText(error)}</p>
          : <p className="wb-snapshot">ดึงข้อมูล {timeFormat.format(new Date(result.fetchedAt))} น. (ไทย)</p>}
      </> : <StateMessage error={enabled && isError} message={enabled
        ? isError ? error?errorText(error):"ยังยืนยันขอบเขต Ads ไม่ได้ · ลองรีเฟรช" : "กำลังโหลดรายงาน…"
        : filters.advertiserId ? "เลือกร้านค้าเพื่อดู GMV Max" : "เลือกบัญชีโฆษณาเพื่อดูข้อมูล"} />}
      <button type="button" className="wb-text-button" onClick={open}>ดูรายละเอียด <ArrowRight size={16} aria-hidden /></button>
    </article>
  );
}

const spendColors = ["#2446e5", "#12837d", "#7555d5"];
function SpendingTrend({filters,currency,embedded=false}:{
  filters:PerformanceFilters; currency:string|null; embedded?:boolean;
}) {
  const ads=useSectionReport("ads",filters), product=useSectionReport("product",filters), live=useSectionReport("live",filters);
  const series=buildSpendTrend(filters.current,{ads:ads.data?.current.days,product:product.data?.current.days,live:live.data?.current.days});
  const fetches=[ads,product,live] as const;
  const hasData=series.some(row=>sources.some(source=>row[source.id]!==null));
  const needsShop=!!filters.advertiserId&&!filters.storeId;
  const loading=Boolean(filters.advertiserId&&(ads.isPending||(!needsShop&&(product.isPending||live.isPending))));
  const dayLabel=(date:string)=>formatDay.format(new Date(date));
  return <section className={embedded?"wb-summary-plot":"wb-panel wb-panel-padded"} aria-label="แนวโน้มค่าโฆษณา">
    <div className="wb-section-heading"><div><h3>แนวโน้มค่าโฆษณารายวัน</h3>
      <p>{dayLabel(filters.current.from)} – {dayLabel(filters.current.to)} · Ads Manager ตามบัญชี · GMV Max ตามร้านที่เลือก</p></div></div>
    <div className="wb-spend-trend-legend">{sources.map((source,i)=><span key={source.id}><i style={{background:spendColors[i]}} aria-hidden="true" />{source.title}</span>)}</div>
    {needsShop&&<p className="wb-note">เลือกร้านค้าเพื่อดูเส้น Product และ LIVE GMV Max</p>}
    {fetches.some(q=>q.isError)&&<p className="wb-note" role="status">บางแหล่งส่งข้อมูลไม่ได้ในรอบนี้ เส้นที่ขาดไม่ใช่ยอดศูนย์</p>}
    {!hasData?<StateMessage message={!filters.advertiserId?"เลือกบัญชีโฆษณาเพื่อดูค่าใช้จ่าย":loading?"กำลังโหลดค่าใช้จ่ายรายวัน…":"ไม่พบยอดใช้จ่ายรายวันที่ TikTok ส่งมาในช่วงนี้"} />:<>
      <div className="wb-chart" role="img" aria-label="กราฟค่าโฆษณารายวัน Ads Manager, Product GMV Max และ LIVE GMV Max">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={series} margin={{top:12,right:18,bottom:4,left:0}}>
            <CartesianGrid stroke="#e7edf8" vertical={false}/>
            <XAxis dataKey="date" minTickGap={22} tickLine={false} axisLine={false} tick={{fill:"#60708c",fontSize:12}} tickFormatter={dayLabel}/>
            <YAxis width={55} tickLine={false} axisLine={false} tick={{fill:"#60708c",fontSize:12}} tickFormatter={(value:number)=>compact.format(value)}/>
            <Tooltip filterNull={false} labelFormatter={(label)=>dayLabel(String(label))}
              formatter={(value,name)=>[display("spend",typeof value==="number"?value:null,currency),name]}/>
            {sources.map((source,i)=><Line key={source.id} dataKey={source.id} name={source.title} stroke={spendColors[i]}
              strokeWidth={i===0?3:2.5} strokeDasharray={i===1?"6 3":undefined} dot={series.length<=31}
              activeDot={{r:5}} connectNulls={false} isAnimationActive={false}/>)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="wb-trend-table">
        <summary>ดูตัวเลขรายวัน</summary>
        <table><thead><tr><th>วันที่</th>{sources.map(source=><th key={source.id}>{source.title}</th>)}</tr></thead>
          <tbody>{series.map(row=><tr key={row.date}><th scope="row">{dayLabel(row.date)}</th>
            {sources.map(source=><td key={source.id}>{display("spend",row[source.id],currency)}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </>}
    <p className="wb-note">ไม่รวมยอดจากสามเส้นเข้าด้วยกัน · ช่วงที่ไม่มีข้อมูลจะแสดงขีดแทนศูนย์</p>
  </section>;
}

function LiveAnalysisMetrics({report,filters,currency}:{
  report:PerformanceReport; filters:PerformanceFilters; currency:string|null;
}){
  const [requested,setRequested]=useState(false);
  const [copyMessage,setCopyMessage]=useState("");
  const viewsQuery=useSectionReport("live",filters,true,requested);
  const totals=report.current.totals;
  const views=viewsQuery.data?.current.totals.liveViews??null;
  const cpo=costPerSkuOrder(totals.spend,totals.orders);
  const fields=[
    {label:"Spend",value:display("spend",totals.spend,currency)},
    {label:"GMV",value:display("gmv",totals.gmv,currency)},
    {label:"ออเดอร์ (SKU)",value:display("orders",totals.orders,currency)},
    {label:"ROI",value:display("roi",totals.roi,currency)},
    {label:"CPO / SKU",value:display("spend",cpo,currency)},
    {label:"LIVE Views",value:display("liveViews",views,currency)},
  ];
  async function copyMetrics(){
    setCopyMessage("");
    try{
      await navigator.clipboard.writeText(JSON.stringify({
        source:"TikTok LIVE GMV Max",scope:filters.storeId,period:filters.current,currency,checkedAt:report.fetchedAt,
        metrics:{spend:totals.spend??null,gmv:totals.gmv??null,skuOrders:totals.orders??null,
          roi:totals.roi??null,costPerSkuOrder:cpo,liveViews:views},
        liveViewsCheckedAt:viewsQuery.data?.fetchedAt??null,
        note:"null = not returned, not loaded or ratio not calculable; GMV is not net profit",
      },null,2));
      setCopyMessage("คัดลอกแล้ว");
    }catch{setCopyMessage("คัดลอกไม่ได้ในเบราว์เซอร์นี้");}
  }
  return <section className="wb-panel wb-panel-padded wb-live-analysis" aria-labelledby="wb-live-analysis-title">
    <div className="wb-section-heading"><div><h3 id="wb-live-analysis-title">ชุดตัวเลข LIVE สำหรับวิเคราะห์ต่อ</h3>
      <p>จากร้านและช่วงวันที่ที่เลือก · CPO = ค่าโฆษณา ÷ จำนวนออเดอร์ (SKU) · ROI ไม่ใช่กำไรสุทธิ</p></div>
      <div className="wb-live-analysis-actions">
        <button type="button" className="wb-text-button" disabled={requested&&viewsQuery.isFetching}
          onClick={()=>requested?void viewsQuery.refetch():setRequested(true)}>{requested&&viewsQuery.isFetching?"กำลังโหลด LIVE Views…":"โหลด LIVE Views"}</button>
        <button type="button" className="wb-text-button" onClick={()=>void copyMetrics()}>คัดลอกชุดตัวเลข</button>
      </div>
    </div>
    <dl>{fields.map(field=><div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
    <p className="wb-note">ขีด = ไม่มีข้อมูล ยังไม่ได้โหลด หรือคำนวณไม่ได้ · ปุ่มคัดลอกไม่ส่งข้อมูลไปยัง AI</p>
    {requested&&viewsQuery.isError&&<p className="wb-note" role="status">รอบนี้โหลด LIVE Views ไม่ได้จาก TikTok</p>}
    {copyMessage&&<p className="wb-note" role="status">{copyMessage}</p>}
  </section>;
}

function RankingCard({ title, items, currency, unavailable, covers, coverLoading, coverError, partial }: {
  title: string; items: RankEntry[]; currency: string | null; unavailable?: boolean; covers?:Map<string,StaticCreativeCover|null>; coverLoading?:boolean; coverError?:boolean; partial?:boolean;
}) {
  const isCreator = title.includes("Creator");
  const Icon = isCreator ? Users : Package;
  return <article className={"wb-panel wb-ranking"+(isCreator?" wb-ranking-creators":"")}>
    <header className="wb-source-title">
      <span className="wb-source-icon wb-source-product"><Icon size={20} aria-hidden /></span>
      <div><h3>{title}</h3><p>{isCreator ? "เรียงตาม GMV ของ Creator ที่ระบุได้ แล้วเทียบออเดอร์ ค่าใช้จ่าย และการแสดงผล" : "เรียงตามยอดขาย GMV ของสินค้า"}</p></div>
    </header>
    {!items.length ? <StateMessage error={unavailable} message={unavailable
      ? "TikTok ไม่คืนรายละเอียด Creator ครบสำหรับตัวกรองนี้ ลองเลือกช่วงวันที่สั้นลง"
      : "ยังไม่มีรายการที่มียอดขายในช่วงนี้"} /> :
      <ol>{items.map((row, index) => <li key={row.id}>
        <span className="wb-rank-number">{index + 1}</span>
        {isCreator&&<div className="wb-rank-cover">
          {row.videoId&&covers?.get(row.videoId)?<img loading="lazy" width={76} height={112} alt={"ปกคลิปของ "+row.name} src={`data:${covers.get(row.videoId)!.mime};base64,${covers.get(row.videoId)!.base64}`}/>:<small>{coverLoading&&row.videoId?"กำลังโหลดภาพปก…":coverError?"ดึงภาพปกไม่สำเร็จ":"TikTok ไม่ส่งภาพปก"}</small>}
          <small>{(row.grossRevenue??0)>0?(partial?"ปกคลิป GMV สูงสุดจากข้อมูลที่ดึงได้":"ปกคลิป GMV สูงสุด"):"ปกคลิปตัวแทน"}</small>
        </div>}
        <div className="wb-rank-label"><strong>{row.name}</strong>
          {row.videoId && <a
            className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-primary hover:underline"
            href={`https://www.tiktok.com/player/v1/${row.videoId}`} target="_blank" rel="noopener noreferrer"
            aria-label={`ดูวิดีโอเด่นของ ${row.name} บน TikTok`}>
            {(row.grossRevenue ?? 0) > 0 ? "ดูวิดีโอยอดขายสูงสุด" : "ดูวิดีโอเด่น"} <ExternalLink size={12} aria-hidden />
          </a>}
          <small>{row.orders == null ? "—" : integer.format(row.orders)} ออเดอร์
            {row.cost != null ? ` · ใช้จ่าย ${display("spend", row.cost, currency)}` : ""}
            {row.grossRevenue != null && row.cost != null && row.cost > 0 ? ` · ROI ${display("roi", row.grossRevenue / row.cost, currency)}` : ""}</small>
          {isCreator && row.videoCount !== undefined && <small>{integer.format(row.videoCount)} วิดีโอที่มีกิจกรรม
            {row.campaignCount !== undefined ? ` · ${integer.format(row.campaignCount)} แคมเปญ` : ""}
            {row.impressions != null ? ` · ${integer.format(row.impressions)} การแสดงผลสินค้า` : ""}</small>}
        </div>
        <div className="wb-rank-value">{isCreator&&<small>Total GMV</small>}<strong className="wb-rank-amount">{display("gmv", row.grossRevenue, currency)}</strong></div>
      </li>)}</ol>}
  </article>;
}

function ProductSpendChart({ items, currency }: { items: RankEntry[]; currency: string | null }) {
  const chart = productSpendChart(items);
  if (!chart.rows.length) return null;
  return <section className="wb-panel wb-panel-padded wb-product-spend-chart" aria-label="ยอดขายและค่าโฆษณาตามสินค้า">
    <div className="wb-section-heading"><div><h3>ยอดขายเทียบค่าโฆษณาตามสินค้า</h3>
      <p>5 สินค้ายอดขายสูงสุดในช่วงที่เลือก · ทั้งสองแท่งใช้สเกลเดียวกัน</p></div></div>
    <div className="wb-summary-key"><div><i className="wb-product-gmv-key" />ยอดขาย (GMV)</div>
      <div><i className="wb-product-cost-key" />ค่าโฆษณา</div></div>
    <ul className="wb-product-chart-list">{chart.rows.map(row => <li key={row.id}>
      <strong>{row.name}</strong>
      <div className="wb-product-chart-bars">{(["gmv","spend"] as const).map(metric => {
        const value = row[metric];
        return <div key={metric} className="wb-product-chart-bar" aria-label={metrics[metric].label}>
          <span className="wb-product-track" aria-hidden="true">
            {value != null && value >= 0 && <span className={metric === "gmv" ? "wb-product-gmv-key" : "wb-product-cost-key"}
              style={{ width: Math.max(0, (value / chart.scale) * 100) + "%" }} />}
          </span>
          <span>{display(metric,value,currency)}</span>
        </div>;
      })}</div>
    </li>)}</ul>
  </section>;
}

function ProductRankings({ filters, currency }: { filters: PerformanceFilters; currency: string | null }) {
  const { advertiserId, storeId, current } = filters;
  const [creatorsRequested,setCreatorsRequested] = useState(false);
  const tierUserId = useAuthStore(state => state.user?.id);
  const product = useQuery({
    queryKey: ["performance", "rankings", advertiserId, storeId, current, "products"],
    queryFn: ({ signal }) => fetchProductRankings(advertiserId, storeId, current, signal, false),
    staleTime: 90_000, retry: false,
  });
  const creator = useQuery({
    queryKey: ["performance", "rankings", advertiserId, storeId, current, "creators"],
    queryFn: ({ signal }) => fetchProductRankings(advertiserId, storeId, current, signal,true,true),
    enabled: creatorsRequested, staleTime: 120_000, retry: false,
  });
  const coverIds=[...new Set(creator.data?.creators.flatMap(row=>row.videoId&&/^\d{16,24}$/.test(row.videoId)?[row.videoId]:[])??[])].slice(0,5);
  const coversQuery=useQuery({queryKey:["performance","product-representative-covers",advertiserId,storeId,current,coverIds],
    queryFn:({signal})=>fetchProductRepresentativeCovers(advertiserId,storeId,coverIds,signal),enabled:coverIds.length>0,
    staleTime:180_000,retry:false,refetchOnWindowFocus:false});
  const creatorCovers=new Map(coversQuery.data?.clips.map(clip=>[clip.id,clip.cover]));
  const unidentifiedVideos = creator.data?.creatorCoverage?.unidentifiedVideos ?? 0;
  return <section aria-labelledby="rankings-heading">
    <div className="wb-section-heading"><h2 id="rankings-heading">อันดับ Product GMV Max</h2>
      <p>{product.data && "ดึงข้อมูล " + timeFormat.format(new Date(product.data.fetchedAt)) + " น. (ไทย)"}</p></div>
    {product.data ? <ProductSpendChart items={product.data.products} currency={currency} /> : <StateMessage error={product.isError}
      message={product.isError ? errorText(product.error) : "กำลังโหลดอันดับสินค้า…"} />}
    {creator.data?.creatorStatus === "partial" && <StateMessage
      message={`อันดับ Creator คำนวณจากข้อมูลที่ TikTok ส่งครบ ${creator.data.creatorCoverage?.completed ?? 0} จาก ${creator.data.creatorCoverage?.total ?? 0} คู่แคมเปญและสินค้า`} />}
    {unidentifiedVideos > 0 && <p className="wb-freshness">
      TikTok ยังไม่ส่งชื่อผู้โพสต์ที่ตรวจสอบได้สำหรับ {integer.format(unidentifiedVideos)} วิดีโอ รายการนี้จัดอันดับจาก Creator ที่ระบุได้
    </p>}
    {creator.data && creator.data.creatorStatus !== "unavailable" && creator.data.creators.length > 0 &&
      <CreatorTierPanel key={`tier:${tierUserId}:${advertiserId}:${storeId}:${current.from}:${current.to}`} rows={creator.data.creators} currency={currency} advertiserId={advertiserId} storeId={storeId} />}
    {creator.data?.deliveredClips&&<CreatorDeliveryFunnel key={`funnel:${tierUserId}:${advertiserId}:${storeId}`} storageKey={`wb-creator-funnel:v1:${tierUserId}:${advertiserId}:${storeId}`} clips={creator.data.deliveredClips} currency={currency} />}
    <div className="wb-rankings-grid">
      {product.data && <RankingCard title="Top 5 สินค้าขายดี" items={product.data.products} currency={currency} />}
      {creator.data ? <RankingCard title="Top 5 Creator" items={creator.data.creators} currency={currency} covers={creatorCovers} coverLoading={coversQuery.isFetching} coverError={coversQuery.isError} partial={creator.data.creatorStatus==="partial"}
        unavailable={creator.data.creatorStatus === "unavailable"} /> : <article className="wb-panel wb-panel-padded">
        <h3>Top 5 Creator</h3>
        {creator.isError && <StateMessage error message={errorText(creator.error)} />}
        <button className="wb-refresh" type="button" disabled={creatorsRequested && creator.isFetching}
          onClick={() => creatorsRequested ? void creator.refetch() : setCreatorsRequested(true)}>
          {creatorsRequested && creator.isFetching ? "กำลังโหลดอันดับ Creator…" : "โหลดอันดับ Creator"}
        </button>
      </article>}
    </div>
  </section>;
}

const adsTrendMetrics = ["spend","impressions","clicks","conversions","ctr","cpc","cpm","costPerConversion","revenue","purchase","roas"] as const;
type AdsTrendMetric=typeof adsTrendMetrics[number];
const validTrendMetric=(x:unknown):x is AdsTrendMetric=>typeof x==="string"&&(adsTrendMetrics as readonly string[]).includes(x);
function prefs(key:string, defaults:AdsTrendMetric[], max:number){
  try{const raw:unknown=JSON.parse(localStorage.getItem(key)??"null");
    if(Array.isArray(raw)){const list=[...new Set(raw.filter(validTrendMetric))].slice(0,max);if(list.length)return list;}
  }catch{}
  return defaults;
}
function adsDailyMetric(values:MetricValues,metric:AdsTrendMetric){
  const spend=values.spend,denominator=metric==="cpm"?values.impressions:values.conversions;
  if(metric==="cpm"||metric==="costPerConversion"){
    return typeof spend==="number"&&typeof denominator==="number"&&denominator>0?spend/denominator*(metric==="cpm"?1000:1):null;
  }
  const value=values[metric];return typeof value==="number"&&Number.isFinite(value)?value:null;
}
function AdsMetricTrend({report,filters,currency,cards,setCards,selected,setSelected}:{report:PerformanceReport;filters:PerformanceFilters;currency:string|null;cards:AdsTrendMetric[];setCards:(value:AdsTrendMetric[])=>void;selected:AdsTrendMetric[];setSelected:(value:AdsTrendMetric[])=>void}){
  function save(key:string,value:AdsTrendMetric[]){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
  function toggleCard(metric:AdsTrendMetric){
    const next=cards.includes(metric)?cards.filter(x=>x!==metric):[...cards,metric];
    if(!next.length)return;setCards(next);save("wb:ads-kpi-metrics:v1",next);
  }
  function toggleTrend(metric:AdsTrendMetric){
    const next=selected.includes(metric)?selected.filter(x=>x!==metric):selected.length<3?[...selected,metric]:[...selected.slice(1),metric];
    if(!next.length)return;setSelected(next);save("wb:ads-daily-trend:v1",next);
  }
  const dayMap=new Map(report.current.days.map(d=>[d.date,d.values]));
  const rows=Array.from({length:daysIn(filters.current)},(_,i)=>{
    const date=shiftDate(filters.current.from,i),values=dayMap.get(date)??{};
    return {date,...Object.fromEntries(selected.map(metric=>[metric,adsDailyMetric(values,metric)]))};
  });
  const hasData=rows.some(row=>selected.some(metric=>(row as Record<string,unknown>)[metric]!=null));
  const dayLabel=(d:string)=>formatDay.format(new Date(d));
  const totalValues=(data:MetricValues):MetricValues=>({...data,cpm:adsDailyMetric(data,"cpm"),costPerConversion:adsDailyMetric(data,"costPerConversion")});
  const now=totalValues(report.current.totals),previous=totalValues(report.comparison.totals);
  return <>
    <details className="wb-panel wb-metric-picker wb-kpi-settings" open={undefined}>
      <summary>Customize Metrics <span>การ์ดด้านบน {cards.length} ตัว</span></summary>
      <div className="wb-metric-picker-body"><p>เลือกเมตริกที่ต้องการแสดงบนการ์ด · ไม่เปลี่ยนแปลงข้อมูลต้นทาง</p>
        <fieldset><legend>ตัวชี้วัดภาพรวม Ads Manager</legend><div className="wb-metric-picker-options">
          {adsTrendMetrics.map(metric=><label key={metric}><input type="checkbox" checked={cards.includes(metric)} disabled={cards.length===1&&cards.includes(metric)} onChange={()=>toggleCard(metric)}/>{metrics[metric].label}</label>)}
        </div></fieldset>
      </div>
    </details>
    <div className="wb-kpi-grid">
      {cards.map(metric=>{const Icon=metrics[metric].icon;const index=selected.indexOf(metric);return <button key={metric} type="button" aria-pressed={index>=0} title="กดเพื่อเลือกเส้นกราฟรายวัน" className="wb-panel wb-kpi wb-selectable-kpi" onClick={()=>toggleTrend(metric)} style={index>=0?{borderColor:spendColors[index]}:undefined}>
        <span className="wb-kpi-icon"><Icon size={18} aria-hidden/></span>
        <MetricValue metric={metric} values={now} previous={previous} currency={currency}/>
        <span className="wb-kpi-previous">ช่วงเปรียบเทียบ {display(metric,previous[metric],currency)}</span>
        {index>=0&&<span className="wb-trend-selection" style={{color:spendColors[index]}}>● แสดงในกราฟ</span>}
      </button>})}
    </div>
    {[...cards,...selected].some(metric=>["revenue","purchase","roas"].includes(metric))&&<p className="wb-note">Revenue, Purchase และ ROAS (Shop) คือยอดที่ TikTok ระบุว่าเกิดจากโฆษณา Ads Manager เท่านั้น · ROAS = Revenue ÷ Spend · Purchase ไม่ใช่ SKU Orders · — คือข้อมูลไม่ครบหรือคำนวณไม่ได้</p>}
    <section className="wb-panel wb-panel-padded" aria-label="แนวโน้ม Ads Manager">
      <div className="wb-section-heading"><div><h3>แนวโน้ม Performance รายวัน</h3><p>{dayLabel(filters.current.from)} – {dayLabel(filters.current.to)} · เลือกได้สูงสุด 3 เมตริก · แต่ละเส้นใช้แกนตามหน่วยจริง</p></div>
      <span>{selected.length}/3 เมตริก</span></div>
      <div className="wb-trend-picker" aria-label="เลือกเมตริกกราฟ">
        {adsTrendMetrics.map(metric=>{const i=selected.indexOf(metric);return <button key={metric} type="button" aria-pressed={i>=0} className="wb-trend-chip" onClick={()=>toggleTrend(metric)} style={i>=0?{borderColor:spendColors[i],color:spendColors[i]}:undefined}>{i>=0?"● ":""}{metrics[metric].label}</button>})}
      </div>
      <p className="wb-note">กดการ์ดด้านบนหรือเลือกจากรายการนี้ได้เลย ถ้าเลือกตัวที่ 4 ระบบจะแทนตัวแรก · — หมายถึงไม่พบข้อมูล ไม่ใช่ศูนย์</p>
      {!hasData?<StateMessage message="ไม่พบข้อมูลของเมตริกที่เลือกในช่วงนี้"/>:<div className="wb-chart" role="img" aria-label="กราฟแนวโน้ม Ads Manager ตามเมตริกที่เลือก">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}><LineChart data={rows} margin={{top:16,right:12,bottom:4,left:0}}>
          <CartesianGrid stroke="#e7edf8" vertical={false}/><XAxis dataKey="date" minTickGap={22} tickLine={false} axisLine={false} tick={{fill:"#60708c",fontSize:12}} tickFormatter={dayLabel}/>
          {selected.map((metric,i)=><YAxis key={metric} yAxisId={metric} orientation={i===0?"left":"right"} width={65} tick={{fill:spendColors[i],fontSize:11}} tickLine={false} axisLine={{stroke:spendColors[i]}} tickFormatter={(v:number)=>metrics[metric].format==="percent"?decimal.format(v)+"%":compact.format(v)}/>)}
          <Tooltip filterNull={false} labelFormatter={v=>dayLabel(String(v))} formatter={(value,name,entry)=>[display(entry.dataKey as AdsTrendMetric,typeof value==="number"?value:null,currency),name]}/>
          {selected.map((metric,i)=><Line key={metric} yAxisId={metric} dataKey={metric} name={metrics[metric].label} stroke={spendColors[i]} strokeWidth={2.8} connectNulls={false} isAnimationActive={false} dot={rows.length<=31} activeDot={{r:5}}/>)}
        </LineChart></ResponsiveContainer>
      </div>}
      <details className="wb-trend-table"><summary>ดูตัวเลขรายวัน</summary><table><thead><tr><th>วันที่</th>{selected.map(metric=><th key={metric}>{metrics[metric].label}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.date}><th scope="row">{dayLabel(row.date)}</th>{selected.map(metric=><td key={metric}>{display(metric,(row as Record<string,unknown>)[metric] as number|null,currency)}</td>)}</tr>)}</tbody></table></details>
    </section>
  </>;
}

function SectionPanel({ section, filters, currency,comparisonBasis,setComparisonBasis }: { section: Section; filters: PerformanceFilters; currency: string | null;comparisonBasis:AdsComparisonBasis;setComparisonBasis:(mode:AdsComparisonBasis)=>void }) {
  const menu = sectionMetrics[section];
  const [adsCards,setAdsCards]=useState<AdsTrendMetric[]>(()=>prefs("wb:ads-kpi-metrics:v1",["spend","impressions","clicks","conversions"],adsTrendMetrics.length));
  const [adsTrend,setAdsTrend]=useState<AdsTrendMetric[]>(()=>prefs("wb:ads-daily-trend:v1",["spend"],3));
  const [campaignSet,setCampaignSet]=useState<{scope:string;ids:string[]}|null>(null);
  const scopeKey=filters.advertiserId+":"+filters.current.from+":"+filters.current.to;
  const onCampaignSet=useCallback((ids:string[])=>setCampaignSet({scope:scopeKey,ids}),[scopeKey]);
  const currentIds=campaignSet?.scope===scopeKey?campaignSet.ids:null;
  const cohortMode=section==="ads"&&comparisonBasis==="current-campaigns";
  const includeCommerce=section==="ads"&&[...adsCards,...adsTrend].some(metric=>["revenue","purchase","roas"].includes(metric));
  const cohortLimit=120;
  const cohortIds=cohortMode&&currentIds&&currentIds.length>0&&currentIds.length<=cohortLimit?currentIds:undefined;
  const query = useSectionReport(section, filters,false,!cohortMode||!!cohortIds,includeCommerce,cohortIds);
  const enabled = Boolean(filters.advertiserId && (section === "ads" || filters.storeId));
  const cohortUnverified=cohortMode&&!!query.data&&query.data.cohortCount!==cohortIds?.length;
  const report = cohortUnverified?undefined:query.data;
  if(section==="ads")return <>
    <section className="wb-panel wb-panel-padded wb-ads-comparison-basis" aria-label="ขอบเขตเปรียบเทียบ Ads Manager">
      <div><h3>ขอบเขตเปรียบเทียบ Ads Manager</h3>
        <p>ปัจจุบัน {filters.current.from} – {filters.current.to} · ช่วงเปรียบเทียบ {filters.comparison.from} – {filters.comparison.to}</p>
        <p>{cohortMode?"เทียบชุดแคมเปญเดียวกันตาม ID ของแคมเปญที่มีกิจกรรมในช่วงปัจจุบัน (ทุก Objective ไม่ขึ้นกับการเรียงหรือแบ่งหน้า)"+(currentIds?` · ${currentIds.length} แคมเปญ`:""):"ทั้งบัญชี: รวมทุกแคมเปญที่มีข้อมูลในแต่ละช่วง รวมแคมเปญที่มีเฉพาะช่วงก่อนหน้า"}</p>
      </div>
      <div role="group" aria-label="เลือกขอบเขตเปรียบเทียบ">
        <button type="button" aria-pressed={cohortMode} onClick={()=>setComparisonBasis("current-campaigns")}>เทียบชุดแคมเปญเดียวกัน</button>
        <button type="button" aria-pressed={!cohortMode} onClick={()=>setComparisonBasis("all-account")}>ข้อมูลย้อนหลังทั้งบัญชี</button>
      </div>
    </section>
    {report?<AdsMetricTrend report={report} filters={filters} currency={currency} cards={adsCards} setCards={setAdsCards} selected={adsTrend} setSelected={setAdsTrend}/>:
      <div className="wb-panel wb-panel-padded"><StateMessage error={enabled&&(query.isError||cohortUnverified)} message={!enabled?"เลือกบัญชีโฆษณาเพื่อดูข้อมูล":query.isError?errorText(query.error):cohortUnverified?"ยังยืนยันรายงานชุดแคมเปญเดียวกันไม่ได้ · ลองรีเฟรช":cohortMode&&!currentIds?"กำลังตรวจชุดแคมเปญในช่วงปัจจุบัน…":cohortMode&&currentIds?.length===0?"ไม่พบแคมเปญที่มีกิจกรรมในช่วงปัจจุบัน · สามารถเลือกข้อมูลย้อนหลังทั้งบัญชีได้":cohortMode&&(currentIds?.length??0)>cohortLimit?`มีแคมเปญมากกว่า ${cohortLimit} รายการ · กรุณาเลือกช่วงสั้นลงหรือข้อมูลย้อนหลังทั้งบัญชี`:"กำลังโหลดรายงาน…"}/></div>}
    {query.isError&&report&&<p className="wb-refresh-error" role="alert">รีเฟรชไม่สำเร็จ · {errorText(query.error)}</p>}
    {enabled&&<AdsDetails key={scopeKey} filters={filters} currency={currency} onCampaignSet={onCampaignSet}/>}
  </>;
  if (!report) return <>
    <div className="wb-panel wb-panel-padded"><StateMessage error={enabled && query.isError}
      message={enabled ? query.isError ? errorText(query.error) : "กำลังโหลดรายงาน…" :
        filters.advertiserId ? "เลือกร้านค้าเพื่อดู GMV Max" : "เลือกบัญชีโฆษณาเพื่อดูข้อมูล"} /></div>
    <SpendingTrend filters={filters} currency={currency} />
  </>;
  return <>
    <div className="wb-kpi-grid">
      {menu.slice(0, 4).map(item => {
        const Icon = metrics[item].icon;
        return <article key={item} className="wb-panel wb-kpi wb-static-kpi">
          <span className="wb-kpi-icon"><Icon size={18} aria-hidden /></span>
          <MetricValue metric={item} values={report.current.totals} previous={report.comparison.totals} currency={currency} />
          <span className="wb-kpi-previous">ช่วงเปรียบเทียบ {display(item, report.comparison.totals[item], currency)}</span>
        </article>;
      })}
    </div>
    {query.isError&&<p className="wb-refresh-error" role="alert">รีเฟรชไม่สำเร็จ · {errorText(query.error)}</p>}
    <SpendingTrend filters={filters} currency={currency}/>
    {section==="live"&&<LiveAnalysisMetrics key={JSON.stringify(filters)} report={report} filters={filters} currency={currency} />}
    {section === "product" && <>
      <ProductCampaigns filters={filters} currency={currency} />
      <ProductRankings key={`${filters.advertiserId}:${filters.storeId}:${filters.current.from}:${filters.current.to}`} filters={filters} currency={currency} />
    </>}
  </>;
}

export function PerformancePage() {
  const viewerId = useAuthStore(state => state.user?.id);
  const isAdmin = useAuthStore(state => state.user?.role === "admin");
  const [params] = useSearchParams();
  const [view, setView] = useState<View>(() => {
    const value = params.get("view");
    return value === "ads" || value === "product" || value === "live" ? value : "overview";
  });
  const initialId = (key: string) => {
    const value = params.get(key) ?? "";
    return /^\d{1,24}$/.test(value) ? value : "";
  };
  const [liveMode,setLiveMode]=useState<"shop"|"creator">(()=>params.get("liveMode")==="creator"?"creator":"shop");
  const [advertiserId, setAdvertiserId] = useState(() => initialId("advertiserId"));
  const [selectedShop, setSelectedShop] = useState(() => initialId("storeId"));
  const chooseInitialRanges = () => {
    const from = params.get("from") ?? "", to = params.get("to") ?? "";
    const range = { from, to };
    const isExact = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
    return isExact(from) && isExact(to) && validRange(range)
      ? { current: range, comparison: priorPeriod(range) } : initialRanges();
  };
  const [dates, setDates] = useState(chooseInitialRanges);
  const [adsComparisonBasis,setAdsComparisonBasis]=useState<AdsComparisonBasis>(DEFAULT_ADS_COMPARISON_BASIS);
  const queryClient = useQueryClient();
  const accounts = useQuery({
    queryKey: ["performance", "accounts"],
    queryFn: ({ signal }) => fetchPerformanceAccounts(signal),
    enabled: isAdmin, staleTime: refreshedEvery, retry: false,
  });
  const account = useQuery({
    queryKey: ["performance", "account", advertiserId],
    queryFn: ({ signal }) => fetchPerformanceAccount(advertiserId, signal),
    enabled: isAdmin && Boolean(advertiserId), staleTime: 300_000, retry: false,
  });
  const showShopFilter=view!=="ads"&&(view!=="live"||liveMode==="shop");
  const stores = useQuery({
    queryKey: ["performance", "stores", advertiserId],
    queryFn: ({ signal }) => fetchPerformanceStores(advertiserId, signal),
    enabled: isAdmin && Boolean(advertiserId) && showShopFilter, staleTime: refreshedEvery, retry: false,
  });
  const storeId = view==="ads"?"":selectedShop
    ? stores.data?.find(store => store.id === selectedShop)?.id ?? ""
    : stores.data?.length === 1 ? stores.data[0]?.id ?? "" : "";
  const filters = { advertiserId, storeId, ...dates };
  const currency = account.data?.currency ?? null;
  const refreshing = useIsFetching({ queryKey: ["performance"] }) > 0;
  const overviewRef=useRef<HTMLElement>(null);
  const [pngBusy,setPngBusy]=useState(false);
  const [pngError,setPngError]=useState("");
  async function exportOverview(){
    if(!overviewRef.current||pngBusy||!advertiserId)return;
    setPngBusy(true);setPngError("");
    try{await downloadOverviewPng(overviewRef.current,{
      account:accounts.data?.find(a=>a.id===advertiserId)?.name??advertiserId,
      shop:stores.data?.find(s=>s.id===storeId)?.name??"", ...dates.current,
      compareFrom:dates.comparison.from,compareTo:dates.comparison.to,currency,timezone:account.data?.timezone,adsComparisonBasis,
    });}catch(error){setPngError(errorText(error));}finally{setPngBusy(false);}
  }
  return <div className="wb-performance">
    <div className="wb-performance-inner">
      <header className="wb-hero">
        <div><h1>Performance Dashboard</h1>
          <p>ติดตามผลโฆษณาและยอดขายบน TikTok พร้อมเปรียบเทียบสองช่วงเวลา</p></div>
        <div className="wb-hero-actions">
          <span className="wb-tiktok-source"><span /> TikTok for Business MCP</span>
          <button className="wb-refresh" type="button" disabled={!isAdmin || refreshing}
            onClick={() => void queryClient.invalidateQueries({ queryKey: ["performance"] })}>
            <RefreshCw size={17} aria-hidden /> รีเฟรช
          </button>
        </div>
      </header>
      {!isAdmin ? <div className="wb-panel wb-panel-padded"><StateMessage message="หน้า Performance เปิดให้ผู้ดูแลระบบที่ได้รับสิทธิ์ดูข้อมูล TikTok" /></div> : <>
        <nav className="wb-performance-nav" aria-label="ประเภทรายงาน Performance">
          {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={view === tab.id} onClick={() => setView(tab.id)}>
            <tab.icon size={18} aria-hidden /> {tab.title}
          </button>)}
        </nav>
        <div className="wb-panel wb-controls">
          {view==="live"&&<div className="wb-live-mode-selector"><span>ประเภท LIVE GMV Max</span><div role="group" aria-label="ประเภท LIVE GMV Max">
            <button type="button" aria-pressed={liveMode==="shop"} onClick={()=>setLiveMode("shop")}>Shop LIVE GMV Max</button>
            <button type="button" aria-pressed={liveMode==="creator"} onClick={()=>setLiveMode("creator")}>Continuous Ads · Creator</button>
          </div><small>{liveMode==="shop"?"เลือกบัญชีโฆษณาและร้าน GMV Max":"เลือกบัญชีโฆษณาของ Creator · ไม่อิงร้านค้า · All shops"}</small></div>}
          <label className="wb-field"><span>{view==="live"&&liveMode==="creator"?"บัญชีโฆษณา Creator":"บัญชีโฆษณา"}</span>
            <select value={advertiserId} onChange={event => { setAdvertiserId(event.target.value); setSelectedShop(""); }}
              disabled={!accounts.data?.length}>
              <option value="">{accounts.isPending ? "กำลังโหลดบัญชี…" : "เลือกบัญชีโฆษณา"}</option>
              {accounts.data?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>
          {showShopFilter&&<label className="wb-field"><span>ร้านค้า GMV Max</span>
            <select value={storeId} onChange={event => setSelectedShop(event.target.value)} disabled={!stores.data?.length}>
              <option value="">{advertiserId && stores.isPending ? "กำลังโหลดร้านค้า…" : "เลือกร้านค้า"}</option>
              {stores.data?.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>}
          <DateRangePicker reportMode maxDays={maxPerformanceDays} dateFrom={dates.current.from} dateTo={dates.current.to}
            onChange={(from,to) => { const current={from,to}; setDates({current,comparison:priorPeriod(current)}); }} />
          <WeeklyPowerPointExport adsComparisonBasis={adsComparisonBasis} creatorMode={view==="live"&&liveMode==="creator"} section={view==="overview"?undefined:view} filters={filters} currency={currency} timezone={account.data?.timezone ?? null}
            account={accounts.data?.find(a => a.id === advertiserId)?.name ?? ""}
            shop={stores.data?.find(s => s.id === storeId)?.name ?? ""}
            unsaved={false} />
        </div>
        <BulkReportExport adsComparisonBasis={adsComparisonBasis} key={view+":"+liveMode} creatorMode={view==="live"&&liveMode==="creator"} accounts={accounts.data??[]} filters={filters} section={view==="overview"?undefined:view} currentShops={showShopFilter?stores.data??[]:[]} unsaved={false}/>
        {accounts.isError && <StateMessage error message={errorText(accounts.error)} />}
        {accounts.isSuccess && accounts.data.length === 0 && <StateMessage message="ไม่พบบัญชีที่ได้รับอนุญาตให้ใช้ในหน้า Performance" />}
        {showShopFilter&&advertiserId && stores.isError && <StateMessage error message={errorText(stores.error)} />}
        {showShopFilter&&advertiserId && stores.isSuccess && stores.data.length === 0 &&
          <StateMessage message="TikTok ไม่คืนร้านที่ใช้ GMV Max ได้สำหรับบัญชีนี้" />}
        <p className="wb-freshness">
          ดึงข้อมูลใหม่ทุก 60 วินาทีขณะเปิดหน้านี้ · ตัวเลขอาจล่าช้าตามรอบรายงานของ TikTok
          {account.data?.timezone ? ` · เขตเวลารายงาน ${account.data.timezone}` : ""}
        </p>
        {view === "overview" ? <section ref={overviewRef} aria-labelledby="overview-heading">
          <div className="wb-section-heading"><h2 id="overview-heading">ภาพรวมผลการดำเนินงาน</h2>
            <button type="button" className="wb-primary wb-png-button" disabled={!advertiserId||pngBusy} onClick={()=>void exportOverview()}><Download size={16} aria-hidden/>{pngBusy?"กำลังสร้าง PNG…":"Export PNG"}</button>
            <p>{formatDay.format(new Date(dates.current.from))} – {formatDay.format(new Date(dates.current.to))} เทียบ {formatDay.format(new Date(dates.comparison.from))} – {formatDay.format(new Date(dates.comparison.to))}</p></div>
          <div className="wb-panel wb-panel-padded wb-customer-shortcut">
            <div><h3>อยากเทียบหลายลูกค้า?</h3><p>ดูอันดับยอดใช้จ่ายและแนวโน้มย้อนหลังทั้งหมดในหน้า Customers</p></div>
            <Link className="wb-video-link" to={"/customers?" + new URLSearchParams(dates.current).toString()}>เปิด Customers <ArrowRight size={16} aria-hidden /></Link>
          </div>
          {pngError&&<StateMessage error message={pngError}/>}
          <AccountSummary filters={filters} currency={currency} basis={adsComparisonBasis} setBasis={setAdsComparisonBasis} />
          <div className="wb-overview-grid">{sources.map(source => <OverviewCard key={source.id} section={source.id} filters={filters}
            currency={currency} basis={adsComparisonBasis} open={() => setView(source.id)} />)}</div>
        </section> : <>
          {view==="live"&&<><LiveCampaignPerformance key={liveMode} filters={filters} currency={currency} mode={liveMode} timezone={account.data?.timezone}/></>}
          {view === "live" && liveMode==="shop" && advertiserId && storeId && <Suspense fallback={<StateMessage message="กำลังเตรียมรายงาน LIVE รายวัน…" />}>
            <LiveDailyReport filters={filters} currency={currency} timezone={account.data?.timezone ?? null}
              shop={stores.data?.find(s => s.id === storeId)?.name ?? ""} />
          </Suspense>}
          {view!=="live"&&<SectionPanel key={view} section={view} filters={filters} currency={currency} comparisonBasis={adsComparisonBasis} setComparisonBasis={setAdsComparisonBasis} />}
          {view === "product" && isAdmin && import.meta.env.VITE_LOCAL_CREATIVE_AUTHORIZATION === "1" &&
            stores.data?.filter(shop => shop.id === storeId).map(shop =>
              <CreativeAuthorizationPanel key={`creative-auth:${viewerId}:${advertiserId}:${shop.id}`} shop={shop.name} />)}
        </>}
      </>}
    </div>
  </div>;
}

const summaryMetrics = ["gmv","spend","orders","roi","adsSpend","impressions","clicks","conversions","ctr","cpc"] as const;
type SummaryTrendMetric=typeof summaryMetrics[number];
const summaryLabel=(key:SummaryTrendMetric)=>key==="spend"?"ยอดใช้จ่ายรวม":(["impressions","clicks","conversions","ctr","cpc"] as string[]).includes(key)?"Ads "+metrics[key].label:metrics[key].label;
function summaryPrefs(key:string,defaults:SummaryTrendMetric[],max:number){
 try{const values:unknown=JSON.parse(localStorage.getItem(key)??"null");if(Array.isArray(values)){const list=[...new Set(values.filter((item):item is SummaryTrendMetric=>(summaryMetrics as readonly string[]).includes(item)))].slice(0,max);if(list.length)return list;}}catch{}
 return defaults;
}
function SummaryMetricTrend({days,selected,toggle,filters,currency}:{days?:{date:string;values:MetricValues}[];selected:SummaryTrendMetric[];toggle:(key:SummaryTrendMetric)=>void;filters:PerformanceFilters;currency:string|null}){
 const map=new Map((days??[]).map(row=>[row.date,row.values]));
 const rows=Array.from({length:daysIn(filters.current)},(_,i)=>{const date=shiftDate(filters.current.from,i);return {date,...Object.fromEntries(selected.map(key=>[key,map.get(date)?.[key]??null]))};});
 const dayLabel=(d:string)=>formatDay.format(new Date(d));
 const hasData=rows.some(row=>selected.some(k=>(row as Record<string,unknown>)[k]!==null));
 return <section className="wb-summary-plot wb-summary-trend" aria-label="แนวโน้มสรุปทั้งบัญชี"><h3>แนวโน้มรายวัน · ทั้งบัญชี</h3><p>รวมทุกร้านที่มีสิทธิ์ · เลือกได้ 3 เมตริก · Impressions, Clicks และ Conversions จาก Ads Manager เท่านั้น</p>
 <div className="wb-trend-picker">{summaryMetrics.map(key=>{let i=selected.indexOf(key);return <button type="button" key={key} className="wb-trend-chip" aria-pressed={i>=0} onClick={()=>toggle(key)} style={i>=0?{borderColor:spendColors[i],color:spendColors[i]}:undefined}>{i>=0?"● ":""}{summaryLabel(key)}</button>})}</div>
 {!hasData?<StateMessage message="ยังไม่มีข้อมูลรายวันครบสำหรับเมตริกที่เลือก"/>:<div className="wb-chart" role="img" aria-label="กราฟรายวันทั้งบัญชี">
 <ResponsiveContainer width="100%" height="100%" minWidth={0}><LineChart data={rows} margin={{top:16,right:12,left:0,bottom:5}}><CartesianGrid stroke="#e7edf8" vertical={false}/><XAxis dataKey="date" minTickGap={22} tickLine={false} axisLine={false} tick={{fill:"#60708c",fontSize:11}} tickFormatter={dayLabel}/>
 {selected.map((key,i)=><YAxis key={key} yAxisId={key} width={62} orientation={i===0?"left":"right"} tick={{fill:spendColors[i],fontSize:10}} axisLine={{stroke:spendColors[i]}} tickFormatter={(v:number)=>metrics[key].format==="percent"?decimal.format(v)+"%":compact.format(v)}/>)}
 <Tooltip filterNull={false} labelFormatter={v=>dayLabel(String(v))} formatter={(v,n,e)=>[display(e.dataKey as SummaryTrendMetric,typeof v==="number"?v:null,currency),n]}/>
 {selected.map((key,i)=><Line key={key} dataKey={key} yAxisId={key} name={summaryLabel(key)} stroke={spendColors[i]} strokeWidth={2.5} connectNulls={false} dot={rows.length<=31} isAnimationActive={false}/>)}
 </LineChart></ResponsiveContainer></div>}
 <details className="wb-trend-table"><summary>ดูตัวเลขรายวัน</summary><table><thead><tr><th>วันที่</th>{selected.map(key=><th key={key}>{summaryLabel(key)}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.date}><th>{dayLabel(row.date)}</th>{selected.map(key=><td key={key}>{display(key,(row as Record<string,unknown>)[key] as number|null,currency)}</td>)}</tr>)}</tbody></table></details>
 <p className="wb-note">ขีดหมายถึงไม่มีข้อมูลที่ยืนยันได้ ไม่ใช่ศูนย์ · ผลรวมไม่แสดงหากดึงข้อมูลร้านไม่ครบ</p></section>;
}



function AccountSummary({ filters, currency,basis,setBasis }: { filters: PerformanceFilters; currency: string | null;basis:AdsComparisonBasis;setBasis:(mode:AdsComparisonBasis)=>void }) {
  const [selected,setSelected]=useState<SummaryTrendMetric[]>(()=>summaryPrefs("wb:summary-trend:v1",["spend"],3));
  const [cards,setCards]=useState<SummaryTrendMetric[]>(()=>summaryPrefs("wb:summary-cards:v1",["gmv","spend","orders","roi"],10));
  function toggle(key:SummaryTrendMetric){const next=selected.includes(key)?selected.filter(k=>k!==key):selected.length<3?[...selected,key]:[...selected.slice(1),key];if(!next.length)return;setSelected(next);try{localStorage.setItem("wb:summary-trend:v1",JSON.stringify(next))}catch{}}
  function toggleCard(key:SummaryTrendMetric){const next=cards.includes(key)?cards.filter(k=>k!==key):[...cards,key];if(!next.length)return;setCards(next);try{localStorage.setItem("wb:summary-cards:v1",JSON.stringify(next))}catch{}}
  const query=useOverviewAccountSummary(filters,basis);
  const mismatch=!!query.data&&query.data.adsComparisonBasis!==basis;
  const result=mismatch?undefined:query.data;
  const coverage = result?.current.coverage;
  const incomplete = result && [result.current, result.comparison].some(({ coverage,totals }) =>
    !coverage.ads || coverage.product !== coverage.stores || coverage.live !== coverage.stores || (basis==="current-campaigns"&&totals.spend==null));
  return <section className="wb-panel wb-panel-padded wb-account-summary" aria-labelledby="account-summary-heading">
    <div className="wb-section-heading">
      <div><h2 id="account-summary-heading">สรุปทั้งบัญชี</h2>
        <p>GMV และออเดอร์จาก Product และ LIVE GMV Max ของทุกร้านที่มีสิทธิ์ · ค่าใช้จ่ายรวม Ads Manager ตามขอบเขตที่เลือกและ GMV Max · ROI = GMV ÷ ค่าใช้จ่ายรวมตามขอบเขตนี้</p>
        <p className="wb-overview-ads-basis-note">Ads Manager: {basis==="current-campaigns"?"เทียบชุดแคมเปญเดียวกัน (แคมเปญที่มีกิจกรรมช่วงปัจจุบัน ทุก Objective)":"ข้อมูลย้อนหลังทั้งบัญชี (รวมแคมเปญที่มีเฉพาะช่วงก่อนหน้า)"}{basis==="current-campaigns"&&result?.adsCohortCount!=null?` · ${result.adsCohortCount} แคมเปญ`:""}</p>
        <div className="wb-overview-ads-basis-controls wb-ads-comparison-basis" role="group" aria-label="ขอบเขตเปรียบเทียบ Ads Manager"><button type="button" aria-pressed={basis==="current-campaigns"} onClick={()=>setBasis("current-campaigns")}>เทียบชุดแคมเปญเดียวกัน</button><button type="button" aria-pressed={basis==="all-account"} onClick={()=>setBasis("all-account")}>ข้อมูลย้อนหลังทั้งบัญชี</button></div></div>
      {result && <p>ดึงข้อมูล {timeFormat.format(new Date(result.fetchedAt))} น. (ไทย)</p>}
    </div>
    {!result ? <StateMessage error={query.isError||mismatch} message={query.isError ? errorText(query.error):mismatch?"ยังยืนยันขอบเขต Ads ที่เลือกไม่ได้ · ลองรีเฟรช"
      : filters.advertiserId ? "กำลังรวมรายงานจากทุกร้านในบัญชี…" : "เลือกบัญชีโฆษณาเพื่อดูยอดรวม"} /> : <>
      {query.isError && <StateMessage error message={errorText(query.error)} />}
      {incomplete && <StateMessage message="TikTok ส่งข้อมูลบางแหล่งไม่ครบ แสดงเฉพาะข้อมูลที่อ่านได้ และซ่อนยอดรวม/ROI ที่ยังยืนยันไม่ได้" />}
      <details className="wb-metric-picker wb-kpi-settings"><summary>Customize Metrics · สรุปทั้งบัญชี <span>{cards.length} ตัว</span></summary><div className="wb-metric-picker-body"><fieldset><legend>เลือกการ์ด</legend><div className="wb-metric-picker-options">{summaryMetrics.map(key=><label key={key}><input type="checkbox" checked={cards.includes(key)} disabled={cards.length===1&&cards.includes(key)} onChange={()=>toggleCard(key)}/>{summaryLabel(key)}</label>)}</div></fieldset></div></details>
      <div className="wb-kpi-grid wb-summary-kpis" aria-label="เปรียบเทียบตัวชี้วัดของสองช่วง">
        {cards.map(key => {
          const Icon=metrics[key].icon;const index=selected.indexOf(key);
          const lookup=(period:typeof result.current)=>key==="adsSpend"?period.adsMetrics?.spend:period.totals[key]??period.adsMetrics?.[key];
          return <button type="button" aria-pressed={index>=0} onClick={()=>toggle(key)} className="wb-summary-metric wb-selectable-kpi" key={key} style={index>=0?{borderColor:spendColors[index]}:undefined}>
            <span className="wb-summary-kpi-top"><Icon size={17} aria-hidden /> {summaryLabel(key)}</span>
            <strong>{display(key,lookup(result.current),currency)}</strong>
            <span className="wb-summary-previous">ช่วงเปรียบเทียบ {display(key,lookup(result.comparison),currency)}</span>
            {!incomplete&&<Delta metric={key} now={lookup(result.current)} before={lookup(result.comparison)}/>}
            {index>=0&&<span className="wb-trend-selection" style={{color:spendColors[index]}}>● แสดงในกราฟ</span>}
          </button>;
        })}
      </div>
      <div className="wb-source-roi-grid" aria-label="ROI แยกแหล่ง GMV Max ทั้งบัญชี">
        {(["product","live"] as const).map(source=>{
          const value=(period:typeof result.current)=>sourceRoi(period.sources[source],period.sourceRoiComplete?.[source]===true);
          const now=value(result.current),before=value(result.comparison);
          return <div key={source} className="wb-summary-metric wb-source-roi-card">
            <span className="wb-summary-kpi-top"><ChartNoAxesCombined size={17} aria-hidden/>ROI {source==="product"?"Product GMV Max":"LIVE GMV Max"}</span>
            <strong>{display("roi",now,currency)}</strong>
            <span className="wb-summary-previous">ช่วงเปรียบเทียบ {display("roi",before,currency)}</span>
            <Delta metric="roi" now={now} before={before}/>
            <small>{result.current.sourceRoiComplete?.[source]===true?"GMV ÷ ค่าโฆษณาของแหล่งนี้เท่านั้น":"ข้อมูล Cost/GMV ยังไม่ครบ"}</small>
          </div>;
        })}
      </div>
      <div className="wb-summary-charts">
        <SummaryMetricTrend days={result.current.days} selected={selected} toggle={toggle} filters={filters} currency={currency}/>
        <div className="wb-summary-source-charts">
          <SpendBreakdown sourcesData={result.current.sources} currency={currency} complete={basis!=="current-campaigns"||result.current.totals.spend!=null} />
          <SalesBreakdown sourcesData={result.current.sources} total={result.current.totals.gmv} complete={result.current.sourceRoiComplete} currency={currency} />
        </div>
      </div>
      {coverage&&<p className="wb-note wb-overview-coverage">ความครอบคลุมรายงานช่วงที่เลือก · Ads Manager {coverage.ads?"อ่านได้":"อ่านไม่สำเร็จ"} · Product {coverage.product}/{coverage.stores} ร้าน · LIVE {coverage.live}/{coverage.stores} ร้าน</p>}
    </>}
    {!result&&<SpendingTrend filters={filters} currency={currency} embedded />}
  </section>;
}

function SpendBreakdown({ sourcesData, currency, complete=true }: { sourcesData: Record<Section, MetricValues>; currency: string | null; complete?:boolean }) {
  const data = sources.map((source, index) => ({
    label: source.title, value: sourcesData[source.id].spend, color: spendColors[index],
  }));
  const slices = data.filter((item): item is typeof item & { value: number } => item.value != null && item.value > 0);
  const total = slices.reduce((sum, item) => sum + item.value, 0);
  const hasAdjustment = data.some(item => (item.value ?? 0) < 0);
  return <div className="wb-summary-plot wb-summary-spend">
    <h3>ค่าใช้จ่ายแยกตามแหล่ง</h3>
    <p>ช่วงที่เลือก</p>
    {complete&&slices.length > 0 && !hasAdjustment ? <div className="wb-spend-donut" role="img" aria-label="กราฟวงกลมสัดส่วนค่าใช้จ่าย">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="label" innerRadius="69%" outerRadius="94%"
            paddingAngle={slices.length > 1 ? 3 : 0} stroke="none" isAnimationActive={false}>
            {slices.map(slice => <Cell key={slice.label} fill={slice.color} />)}
          </Pie>
          <Tooltip formatter={value => display("spend", typeof value === "number" ? value : null, currency)} />
        </PieChart>
      </ResponsiveContainer>
      <div className="wb-spend-center" aria-hidden="true">
        <span>รวม</span><strong>{display("spend", total, currency)}</strong>
      </div>
    </div> : <StateMessage message={!complete?"ข้อมูล Cost ยังไม่ครบ จึงไม่แสดงยอดรวมและสัดส่วน":hasAdjustment ? "มีรายการปรับลด โปรดดูค่าใช้จ่ายแยกด้านล่าง" : "ไม่มีค่าใช้จ่ายที่มากกว่าศูนย์ในช่วงนี้"} />}
    <ul className="wb-spend-key">
      {data.map(source => <li key={source.label}><i style={{ background: source.color }} aria-hidden="true" />
        <span>{source.label}</span><strong>{display("spend", source.value, currency)}</strong></li>)}
    </ul>
  </div>;
}

function SalesBreakdown({sourcesData,total,complete,currency}:{
  sourcesData:Record<Section,MetricValues>;total:number|null|undefined;
  complete?:{product:boolean;live:boolean};currency:string|null;
}){
  const sales=salesSourceBreakdown(sourcesData.product.gmv,sourcesData.live.gmv,total,complete);
  const data=[
    {label:"Product GMV Max",value:sales.values.product,share:sales.shares.product,color:spendColors[1]},
    {label:"LIVE GMV Max",value:sales.values.live,share:sales.shares.live,color:spendColors[2]},
  ];
  const slices=data.filter((item):item is typeof item&{value:number}=>item.value!==null&&item.value>0);
  return <div className="wb-summary-plot wb-summary-sales" aria-label="ยอดขายแยกตามแหล่ง">
    <h3>ยอดขายแยกตามแหล่ง</h3>
    <p>GMV ของ Product และ LIVE GMV Max · ไม่รวม Ads Manager ซ้ำ</p>
    {sales.showShares?<div className="wb-spend-donut" role="img" aria-label="กราฟวงกลมสัดส่วนยอดขาย">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}><PieChart>
        <Pie data={slices} dataKey="value" nameKey="label" innerRadius="69%" outerRadius="94%" paddingAngle={slices.length>1?3:0} stroke="none" isAnimationActive={false}>
          {slices.map(slice=><Cell key={slice.label} fill={slice.color}/>)}
        </Pie><Tooltip formatter={value=>display("gmv",typeof value==="number"?value:null,currency)}/>
      </PieChart></ResponsiveContainer>
      <div className="wb-spend-center" aria-hidden="true"><span>รวม GMV</span><strong>{display("gmv",sales.total,currency)}</strong></div>
    </div>:<div className="wb-sales-incomplete">
      <StateMessage message={!sales.known?"ข้อมูลต้นทางยังไม่ครบ · ไม่แสดงสัดส่วน":sales.adjusted?"มีรายการปรับลด · ไม่แสดงสัดส่วน":"ไม่มี GMV ที่มากกว่าศูนย์ในช่วงนี้"}/>
      <p>{sales.known?"รวม GMV":"GMV ที่อ่านได้"} <strong>{display("gmv",sales.total,currency)}</strong></p>
    </div>}
    <ul className="wb-spend-key wb-sales-key">{data.map(source=><li key={source.label}>
      <i style={{background:source.color}} aria-hidden="true"/><span>{source.label}</span>
      <strong>{display("gmv",source.value,currency)}</strong><small>{source.share==null?"—":decimal.format(source.share)+"%"}</small>
    </li>)}</ul>
  </div>;
}

const objectiveNames: Record<string, string> = {
  REACH: "Reach", AWARENESS: "Awareness", RF_REACH: "Reach & Frequency", VIDEO_VIEWS: "Video Views",
  ENGAGEMENT: "Engagement", BRAND_CONSIDERATION: "Brand Consideration", COMMUNITY_INTERACTION: "Community Interaction", TRAFFIC: "Traffic",
  LEAD_GENERATION: "Lead Generation", PRODUCT_SALES: "Product Sales", SALES: "Sales",
  WEB_CONVERSIONS: "Web Conversions", APP_PROMOTION: "App Promotion",
};
function objectiveName(key: string) {
  return objectiveNames[key] ?? (key ? key.replaceAll("_", " ") : "TikTok ไม่ระบุ");
}

type InsightRow = { id: string; name: string; values: MetricValues };
type InsightSort={metric:Metric;desc:boolean};
function SortableMetricHeader({metric,sort,onSort}:{metric:Metric;sort?:InsightSort;onSort:()=>void}){
  const {attributes,listeners,setNodeRef,setActivatorNodeRef,transform,transition,isDragging}=useSortable({id:metric});
  return <th ref={setNodeRef} style={{transform:CSS.Transform.toString(transform),transition,position:"relative",zIndex:isDragging?2:undefined}}
    aria-sort={sort?.metric===metric?(sort.desc?"descending":"ascending"):"none"}>
    <div className="wb-sortable-metric-heading">
      <button ref={setActivatorNodeRef} type="button" className="wb-metric-drag" {...attributes} {...listeners}
        aria-label={"ย้ายคอลัมน์ "+metrics[metric].label} title="ลากเพื่อย้ายคอลัมน์ หรือใช้ Space และปุ่มลูกศร"><GripVertical size={14} aria-hidden/></button>
      <button type="button" onClick={onSort}>{metrics[metric].label} {sort?.metric===metric?(sort.desc?"↓":"↑"):"↕"}</button>
    </div>
  </th>;
}


function InsightsTable<T extends InsightRow>({ rows, columns, currency, label, detail, detailTitle, detailInName=false, tableClassName="",onReorder,status,onVisibleIds }: {
  rows: T[]; columns: readonly Metric[]; currency: string | null; label: string;
  detail?: (row: T) => ReactNode; detailTitle?: string; detailInName?: boolean; tableClassName?:string;onReorder?:(next:Metric[])=>void;status?:(row:T)=>ReactNode;onVisibleIds?:(ids:string[])=>void;
}) {
  const [limit, setLimit] = useState(12);
  const [sort,setSort]=useState<InsightSort>();
  const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
  const sorted=sort&&columns.includes(sort.metric)?[...rows].sort((a,b)=>{
    const left=a.values[sort.metric],right=b.values[sort.metric];
    if(left==null)return right==null?0:1;
    if(right==null)return -1;
    return sort.desc?right-left:left-right;
  }):rows;
  const displayed=sorted.slice(0,limit);
  const visibleIdKey=displayed.map(row=>row.id).join(",");
  useEffect(()=>{onVisibleIds?.(visibleIdKey?visibleIdKey.split(","):[]);},[onVisibleIds,visibleIdKey]);
  if (!rows.length) return <StateMessage message="TikTok ไม่คืนรายการที่มีกิจกรรมในช่วงนี้" />;
  const table=<div className="wb-insight-scroll">
      <table className={"wb-insight-table "+tableClassName} aria-label={label}>
        <thead><tr><th>{label}</th>{status&&<th>สถานะล่าสุด</th>}{detail && !detailInName && <th>{detailTitle}</th>}
          {columns.map(metric => onReorder?<SortableMetricHeader key={metric} metric={metric} sort={sort} onSort={()=>setSort({metric,desc:sort?.metric!==metric||!sort.desc})}/>:<th key={metric} aria-sort={sort?.metric===metric?(sort.desc?"descending":"ascending"):"none"}><button type="button" onClick={()=>setSort({metric,desc:sort?.metric!==metric||!sort.desc})}>{metrics[metric].label} {sort?.metric===metric?(sort.desc?"↓":"↑"):"↕"}</button></th>)}</tr></thead>
        <tbody>{displayed.map(row => <tr key={row.id}>
          <th scope="row" className={detailInName?"wb-insight-name wb-creative-name":"wb-insight-name"}>{detailInName&&detail?detail(row):row.name}</th>
          {status&&<td>{status(row)}</td>}{detail && !detailInName && <td>{detail(row)}</td>}
          {columns.map(metric => <td key={metric}>{display(metric, row.values[metric], currency)}</td>)}
        </tr>)}</tbody>
      </table>
    </div>;
  return <>
    {onReorder?<DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({active,over})=>{
      if(over&&active.id!==over.id)onReorder(reorderMetricColumns(columns,String(active.id),String(over.id)));
    }}><SortableContext items={[...columns]} strategy={horizontalListSortingStrategy}>{table}</SortableContext></DndContext>:table}
    {rows.length > limit && <button className="wb-text-button" type="button" onClick={() => setLimit(limit + 12)}>
      แสดงเพิ่ม ({rows.length - limit} รายการ)
    </button>}
  </>;
}

const creativeCommerceColumns = ["purchase", "roas", "costPerPurchase", "revenue"] as const;
const creativeCoreColumns = ["spend", "impressions", "cpm", "clicks", "ctr", "cpc", "conversions"] as const;
const creativeVideoColumns = ["videoViews", "views2s", "views6s", "completedViews",
  "costPerVideoView", "costPer6sView", "completionRate", "view6sRate"] as const;
const creativeOptions = (material: CreativeMaterial): Metric[] => [
  ...creativeCoreColumns, ...(material === "VIDEO" ? creativeVideoColumns : []), ...creativeCommerceColumns,
];
const defaultCreativeColumns = (material: CreativeMaterial): Metric[] => [
  ...creativeCoreColumns, ...(material === "VIDEO" ? creativeVideoColumns.slice(0, 4) : []), ...creativeCommerceColumns.filter(key=>key!=="revenue"),
];
function loadCreativeColumns(storageKey: string, material: CreativeMaterial): Metric[] {
  const valid=creativeOptions(material);
  try {
    const raw: unknown=JSON.parse(localStorage.getItem(storageKey) ?? "null");
    if (Array.isArray(raw)) {
      const chosen=[...new Set(raw.filter((key): key is Metric => typeof key==="string" && valid.includes(key as Metric)))];
      if (chosen.length) return chosen;
    }
  } catch { /* Use defaults if local storage is unavailable. */ }
  return defaultCreativeColumns(material);
}
const campaignMetricStorage = "whalebuddy-campaign-metrics-v1";

function storedCampaignMetrics(storageKey: string) {
  try { return readCampaignMetrics(localStorage.getItem(storageKey)); }
  catch { return readCampaignMetrics(null); }
}

function CampaignStatusBadge({status,loading}:{status?:AdsCampaignStatus;loading:boolean}){
  const state=status?.status??"unknown";
  const label=state==="active"?"Active":state==="inactive"?"Inactive":state==="pending"?"Pending":state==="enabled_unknown"?"Enabled · ไม่ทราบการส่ง":loading&&!status?"กำลังตรวจ…":"Unknown";
  const raw=[status?.operationStatus,status?.secondaryStatus].filter(Boolean).join(" / ");
  const title=raw||"TikTok ยังไม่ยืนยันสถานะ";
  return <span className={"wb-campaign-status wb-campaign-status-"+state} title={title} aria-label={label+" · "+title}>
    <i aria-hidden="true"/>{label}
  </span>;
}

function AdsDetails({ filters, currency,onCampaignSet }: { filters: PerformanceFilters; currency: string | null;onCampaignSet?:(ids:string[])=>void }) {
  const { advertiserId, current } = filters;
  const [visibleCampaignIds,setVisibleCampaignIds]=useState<string[]>([]);
  const campaignStatusIds=[...new Set(visibleCampaignIds.slice(0,adsCampaignStatusLimit))].sort();
  const campaignStatuses=useQuery({
    queryKey:["performance","ads-campaign-statuses",advertiserId,campaignStatusIds],
    queryFn:({signal})=>fetchAdsCampaignStatuses(advertiserId,campaignStatusIds,signal),
    enabled:!!advertiserId&&campaignStatusIds.length>0,staleTime:60_000,refetchInterval:120_000,retry:false,
  });
  const statusById=new Map(campaignStatuses.data?.statuses.map(row=>[row.id,row])??[]);
  const [objective, setObjective] = useState("all");
  const userId = useAuthStore(state => state.user?.id);
  const storageKey = campaignMetricStorage + (userId ? ":" + userId : "");
  const [columns, setColumns] = useState<CampaignMetric[]>(() => storedCampaignMetrics(storageKey));
  function saveColumns(next: CampaignMetric[]) {
    setColumns(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Still applies in this view. */ }
  }
  function toggleColumn(metric: CampaignMetric) {
    if (columns.includes(metric)) {
      if (columns.length > 1) saveColumns(columns.filter(x => x !== metric));
    } else saveColumns([...columns, metric]);
  }
  const [creativePage, setCreativePage] = useState(1);
  const [material, setMaterial] = useState<CreativeMaterial>("VIDEO");
  const [selectedCampaign, setSelectedCampaign] = useState<{ id: string; name: string } | null>(null);
  const shownMaterial = selectedCampaign ? "VIDEO" : material;
  const creativeStorageKey = `whalebuddy-creative-metrics-v1:${userId ?? "local"}:${shownMaterial}`;
  const [creativePreferences,setCreativePreferences]=useState<Record<string,Metric[]>>({});
  const displayedCreativeColumns=creativePreferences[creativeStorageKey]??loadCreativeColumns(creativeStorageKey,shownMaterial);
  function saveCreativeColumns(next: Metric[]) {
    setCreativePreferences(previous=>({...previous,[creativeStorageKey]:next}));
    try { localStorage.setItem(creativeStorageKey,JSON.stringify(next)); } catch { /* Still applies in this view. */ }
  }
  function toggleCreativeColumn(key: Metric) {
    if (displayedCreativeColumns.includes(key)) {
      if (displayedCreativeColumns.length > 1) saveCreativeColumns(displayedCreativeColumns.filter(x=>x!==key));
    } else saveCreativeColumns([...displayedCreativeColumns,key]);
  }
  function showCampaign(campaign: { id: string; name: string }) {
    setSelectedCampaign({ id: campaign.id, name: campaign.name });
    setCreativePage(1);
    requestAnimationFrame(() => {
      const heading = document.getElementById("ads-creatives-heading");
      heading?.scrollIntoView({ block: "start" });
      heading?.focus({ preventScroll: true });
    });
  }
  const campaigns = useQuery({
    queryKey: ["performance", "ads-campaigns", advertiserId, current,...(columns.includes("revenue")?["revenue"]:[])],
    queryFn: ({ signal }) => fetchAdsCampaigns(advertiserId, current, signal,columns.includes("revenue")),
    staleTime: 45_000, refetchInterval: refreshedEvery, retry: false,
  });
  const currentSetKey=campaigns.data?[...new Set(campaigns.data.map(row=>row.id))].sort().join(","):undefined;
  useEffect(()=>{if(currentSetKey!==undefined)onCampaignSet?.(currentSetKey?currentSetKey.split(","):[]);},[currentSetKey,onCampaignSet]);
  const creatives = useQuery({
    queryKey: ["performance", "ads-creatives", advertiserId, current, creativePage, shownMaterial, selectedCampaign?.id,...(displayedCreativeColumns.includes("revenue")?["revenue"]:[])],
    queryFn: ({ signal }) => fetchAdsCreatives(advertiserId, current, creativePage, shownMaterial, signal, selectedCampaign?.id, "none",displayedCreativeColumns.includes("revenue")),
    staleTime: 45_000, refetchInterval: refreshedEvery, retry: false,
  });
  const covers = useQuery({
    queryKey: ["performance", "ads-creative-thumbnails", advertiserId, current, creativePage, selectedCampaign?.id],
    queryFn: ({ signal }) => fetchAdsCreatives(advertiserId,current,creativePage,"VIDEO",signal,selectedCampaign?.id,"only"),
    enabled: shownMaterial==="VIDEO" && !!creatives.data?.creatives.length,
    staleTime: 5*60_000, retry: false,
  });
  const coversById = new Map(covers.data?.creatives.map(row=>[row.id,row])??[]);
  const selectedId = selectedCampaign?.id ?? "";
  const showAdvertised = columns.includes("videosAdvertised");
  const advertised = useQuery({
    queryKey: ["performance", "ads-advertised-videos", advertiserId, current, selectedId],
    queryFn: ({ signal }) => fetchAdsAdvertisedVideos(advertiserId, current, selectedId, signal),
    enabled: showAdvertised && !!selectedId && !!campaigns.data?.some(c => c.id === selectedId),
    staleTime: 60_000, retry: false,
  });
  const objectives = new Map<string, { count: number; spend: number | null }>();
  for (const campaign of campaigns.data ?? []) {
    const count = objectives.get(campaign.objective)?.count ?? 0;
    const spend = objectives.get(campaign.objective)?.spend ?? null;
    objectives.set(campaign.objective, { count: count + 1, spend: campaign.values.spend == null ? spend : (spend ?? 0) + campaign.values.spend });
  }
  const activeObjective = objective === "all" || objective === "upper" || objective==="middle" || objectives.has(objective) ? objective : "all";
  const visible = campaigns.data?.filter(campaign =>
    activeObjective === "all" || (activeObjective === "upper" ? funnelStage(campaign)==="Upper" : activeObjective==="middle"?funnelStage(campaign)==="Middle":campaign.objective === activeObjective))
    .map(c => ({ ...c, values: { ...withCampaignRates(c.values), videosAdvertised: c.id === selectedId ? advertised.data?.count ?? null : null } }));
  return <>
    <section className="wb-panel wb-panel-padded" aria-labelledby="ads-funnel-heading">
      <div className="wb-section-heading"><div><h2 id="ads-funnel-heading">Campaign Objective</h2>
        <p>แคมเปญที่มีกิจกรรมในช่วงที่เลือก · Reach แสดงรายแคมเปญ · สถานะจาก TikTok ล่าสุด ไม่ใช่สถานะย้อนหลังตามช่วงรายงาน</p></div>
        <label className="wb-field"><span>กรอง Objective</span>
          <select value={activeObjective} onChange={event => setObjective(event.target.value)}>
            <option value="all">ทุก Objective</option><option value="upper">Upper Funnel</option><option value="middle">Middle Funnel</option>
            {[...objectives.keys()].map(key => <option value={key} key={key}>{objectiveName(key)}</option>)}
          </select>
        </label>
      </div>
      {objectives.size > 0 && <div className="wb-objectives">
        {[...objectives.entries()].sort((a, b) => (b[1].spend ?? 0) - (a[1].spend ?? 0)).map(([name, stats]) =>
          <button type="button" key={name} aria-pressed={activeObjective === name} onClick={() => setObjective(name)}>
            <strong>{objectiveName(name)}</strong><span>{integer.format(stats.count)} แคมเปญ · {display("spend", stats.spend, currency)}</span>
          </button>)}
      </div>}
      <details className="wb-metric-picker">
        <summary>Customize Metrics <span>แสดง {columns.length} ตัว</span></summary>
        <div className="wb-metric-picker-body">
          <p>เลือกคอลัมน์ในตารางแคมเปญ · Revenue, Purchase และ ROAS มาจากยอด TikTok Shop ที่ระบุว่าเกิดจาก Ads Manager · ลากที่ไอคอนหัวคอลัมน์เพื่อจัดลำดับ ระบบจำค่าที่เลือกไว้ในเบราว์เซอร์นี้</p>
          <fieldset><legend>Metric ในตารางแคมเปญ</legend><div className="wb-metric-picker-options">
            {campaignMetricOptions.map(key => <label key={key}>
              <input type="checkbox" checked={columns.includes(key)} disabled={columns.length === 1 && columns.includes(key)}
                onChange={() => toggleColumn(key)} /> {metrics[key].label}
            </label>)}
          </div></fieldset>
          <button type="button" className="wb-text-button" onClick={() => saveColumns([...campaignMetricDefaults])}>คืนค่าเริ่มต้น</button>
        </div>
      </details>
      {showAdvertised && <p className="wb-note" aria-live="polite">Videos Advertised นับชิ้นวิดีโอไม่ซ้ำที่มี Impression ในช่วงที่เลือก กด «ดู Creative» เพื่อดึงยอดของแคมเปญนั้น
        {advertised.isFetching ? " · กำลังโหลด" : advertised.isError ? " · ดึงยอดไม่ได้ในรอบนี้" : ""}</p>}
      {campaigns.isError && <StateMessage error message={errorText(campaigns.error)} />}
      {visibleCampaignIds.length>0&&<p className="wb-note" role="status">Active = TikTok ยืนยันกำลังส่งโฆษณา · Inactive = หยุดหรือส่งไม่ได้ · Enabled/Unknown = ยังยืนยันการส่งไม่ได้
        {campaignStatuses.data?.checkedAt?" · ตรวจล่าสุด "+timeFormat.format(new Date(campaignStatuses.data.checkedAt))+" น. (ไทย)":""}
        {campaignStatuses.isFetching?" · กำลังตรวจ":campaignStatuses.isError||campaignStatuses.data?.incomplete?" · ตรวจได้ไม่ครบ":""}
        {visibleCampaignIds.length>adsCampaignStatusLimit?" · ตรวจเฉพาะ "+adsCampaignStatusLimit+" แคมเปญแรกที่แสดง":""}</p>}
      {visible ? <InsightsTable key={activeObjective} rows={visible} label="แคมเปญ" columns={columns} currency={currency} onReorder={next=>saveColumns(next.filter((metric):metric is CampaignMetric=>(campaignMetricOptions as readonly string[]).includes(metric)))}
        tableClassName="wb-ads-campaign-table" onVisibleIds={setVisibleCampaignIds} status={row=><CampaignStatusBadge status={statusById.get(row.id)} loading={campaignStatuses.isFetching}/>}
        detailTitle="Objective / Creative" detail={row => <div className="wb-campaign-drill">
          <span>{objectiveName(row.objective)}</span>
          <button type="button" className="wb-text-button" aria-controls="ads-creatives-panel"
            aria-pressed={selectedCampaign?.id === row.id} onClick={() => showCampaign(row)}>
            ดู Creative <ArrowRight size={13} aria-hidden />
          </button>
        </div>} /> :
        !campaigns.isError && <StateMessage message="กำลังโหลดแคมเปญจาก Ads Manager…" />}
    </section>
    <section id="ads-creatives-panel" className="wb-panel wb-panel-padded" aria-labelledby="ads-creatives-heading">
      <div className="wb-section-heading"><div><h2 id="ads-creatives-heading" tabIndex={-1}>Creative Performance</h2>
        <p>{selectedCampaign ? "ผลงานวิดีโอเฉพาะแคมเปญนี้ ตามช่วงวันที่เลือก" :
          "ผลงานรายชิ้นรวมทั้งบัญชี · กดดู Creative ที่แถวแคมเปญเพื่อแยกผลงาน"}</p></div>
        {selectedCampaign ? <button className="wb-text-button" type="button" onClick={() => { setSelectedCampaign(null); setCreativePage(1); }}>
          ดูรวมทั้งบัญชี
        </button> : <label className="wb-field"><span>ประเภท Creative</span>
          <select value={material} onChange={event => { setMaterial(event.target.value as CreativeMaterial); setCreativePage(1); }}>
            <option value="VIDEO">วิดีโอ</option><option value="IMAGE">รูปภาพ</option><option value="INSTANT_PAGE">Instant Page</option>
          </select>
        </label>}
      </div>
      <details className="wb-metric-picker">
        <summary>Customize Metrics <span>แสดง {displayedCreativeColumns.length} ตัว</span></summary>
        <div className="wb-metric-picker-body">
          <p>เลือกคอลัมน์ของ Creative Performance แยกจากตารางแคมเปญ ระบบจะจำไว้ในเบราว์เซอร์นี้</p>
          <fieldset><legend>Metric ในตาราง Creative</legend><div className="wb-metric-picker-options">
            {creativeOptions(shownMaterial).map(key => <label key={key}>
              <input type="checkbox" checked={displayedCreativeColumns.includes(key)}
                disabled={displayedCreativeColumns.length===1&&displayedCreativeColumns.includes(key)}
                onChange={()=>toggleCreativeColumn(key)} /> {metrics[key].label}
            </label>)}
          </div></fieldset>
          <button type="button" className="wb-text-button" onClick={()=>saveCreativeColumns(defaultCreativeColumns(shownMaterial))}>คืนค่าเริ่มต้น</button>
        </div>
      </details>
      {displayedCreativeColumns.some(key=>creativeCommerceColumns.some(metric=>metric===key)) &&
        <p className="wb-note">Revenue, Purchase และ ROAS เป็นข้อมูลที่ TikTok ระบุว่าเกิดจาก Ads Manager ระดับ Creative · “—” หมายถึงไม่มีข้อมูลหรือคำนวณไม่ได้ ไม่ใช่ยอด 0</p>}
      {selectedCampaign && <div className="wb-creative-detail-hint" role="status">
        <strong>Campaign: {selectedCampaign.name}</strong>
        <p>แสดงเฉพาะวิดีโอที่ TikTok มีข้อมูลในช่วงที่เลือก · สินทรัพย์ประเภทอื่นหรือตัวแอด ดูใน TikTok Ads Manager</p>
        <a className="wb-video-link" href="https://ads.tiktok.com/" target="_blank" rel="noopener noreferrer">เปิด TikTok Ads Manager <ExternalLink size={13} aria-hidden /></a>
      </div>}
      {creatives.isError && <StateMessage error message={errorText(creatives.error)} />}
      {creatives.data ? <>
        <InsightsTable key={`${selectedCampaign?.id ?? "account"}:${shownMaterial}:${creativePage}`} rows={creatives.data.creatives.map(row=>({...row,values:withCampaignRates(row.values)}))} label="Creative"
          columns={displayedCreativeColumns} currency={currency}
          detailTitle="วิดีโอ" detailInName={shownMaterial==="VIDEO"} detail={shownMaterial === "VIDEO" ? row => {
            const candidate=coversById.get(row.id);
            const match=candidate&&(!row.videoId||!candidate.videoId||candidate.videoId===row.videoId)?candidate:undefined;
            const cover=match?.cover??row.cover;
            const href=match?.link??row.link??(row.videoId?"https://www.tiktok.com/@/video/"+row.videoId:null);
            return <div className="wb-creative-preview">
              <CreativeStaticCover advertiserId={advertiserId} postId={row.videoId??match?.videoId} cover={cover} name={row.name} adsLoading={covers.isFetching}/>
              <small className="wb-creative-id">{row.id}</small>
              {href?<a className="wb-video-link" target="_blank" rel="noopener noreferrer" href={href}>ดูบน TikTok <ExternalLink size={12} aria-hidden /></a>:<small>ยังไม่มีลิงก์ที่ยืนยันได้</small>}
            </div>;
          }:undefined} />
          {creatives.data.pages>1&&<p className="wb-note">การเรียง Metric ใช้กับรายการในหน้าปัจจุบัน</p>}
        {creatives.data.pages > 1 && <nav className="wb-creative-pagination" aria-label="หน้า Creative">
          <button className="wb-text-button" type="button" disabled={creativePage <= 1} onClick={() => setCreativePage(creativePage - 1)}>ก่อนหน้า</button>
          <span>หน้า {creatives.data.page} จาก {creatives.data.pages} · {integer.format(creatives.data.total)} รายการ</span>
          <button className="wb-text-button" type="button" disabled={creativePage >= creatives.data.pages} onClick={() => setCreativePage(creativePage + 1)}>ถัดไป</button>
        </nav>}
      </> : !creatives.isError && <StateMessage message="กำลังโหลดผลงาน Creative…" />}
    </section>
  </>;
}

const campaignStatus: Record<string, string> = {
  ENABLE: "เปิด", DISABLE: "ปิด", STATUS_DELIVERY_OK: "กำลังแสดง", STATUS_DELETE: "ลบแล้ว",
};

type ProductCreativeRow=InsightRow&{productCount:number;productIds?:string[]};
const creativePageSize=5;
const productCreativeColumns=["spend","gmv","orders","roi","adConversionRate"] as const;
function ProductCreativeTable({rows,filters,currency}:{rows:ProductCreativeRow[];filters:PerformanceFilters;currency:string|null}){
  const {advertiserId,storeId,current}=filters;
  const [page,setPage]=useState(0);
  const [sort,setSort]=useState<{metric:typeof productCreativeColumns[number];desc:boolean}>({metric:"spend",desc:true});
  const sorted=[...rows].sort((a,b)=>{
    const x=a.values[sort.metric],y=b.values[sort.metric];
    if(x==null)return y==null?a.id.localeCompare(b.id):1;
    if(y==null)return -1;
    return (sort.desc?y-x:x-y)||a.id.localeCompare(b.id);
  });
  const pages=Math.ceil(sorted.length/creativePageSize);
  const shownPage=Math.min(page,Math.max(0,pages-1));
  const visible=sorted.slice(shownPage*creativePageSize,(shownPage+1)*creativePageSize);
  const ids=visible.filter(row=>/^\d{16,24}$/.test(row.id)).map(row=>row.id);
  const productIds=[...new Set(visible.flatMap(row=>row.productIds??[]))].sort().slice(0,10);
  const metadata=useQuery({queryKey:["performance","product-visible-creative-metadata",advertiserId,storeId,current,ids,productIds],
    queryFn:({signal})=>fetchProductRepresentativeCovers(advertiserId,storeId,ids,signal,productIds),
    enabled:ids.length>0,staleTime:300_000,retry:false,refetchOnWindowFocus:false});
  const byId=new Map(metadata.data?.clips.map(row=>[row.id,row]));
  if(!rows.length)return <StateMessage message="TikTok ไม่คืนรายการวิดีโอสำหรับตัวกรองนี้"/>;
  return <><div className="wb-insight-scroll"><table className="wb-insight-table wb-product-creative-table" aria-label="Creative / Creator">
    <thead><tr><th>Creative / Creator</th>{productCreativeColumns.map(metric=><th key={metric}
      aria-sort={sort.metric===metric?(sort.desc?"descending":"ascending"):"none"}>
      <button type="button" title={metric==="adConversionRate"?"TikTok paid conversions / paid product clicks (ไม่รวม LIVE); — เมื่อคลิกเป็นศูนย์หรือคลิปมีหลายสินค้าที่ไม่มีค่า aggregate ยืนยัน":undefined} onClick={()=>{setSort(old=>({metric,desc:old.metric!==metric||!old.desc}));setPage(0)}}>{metrics[metric].label} {sort.metric===metric?(sort.desc?"↓":"↑"):"↕"}</button></th>)}</tr></thead>
    <tbody>{visible.map(row=>{
      const extra=byId.get(row.id);const name=row.name!==row.id?row.name:extra?.creatorName;
      return <tr key={row.id}><th scope="row" className="wb-insight-name wb-product-creative-name"><div className="wb-product-creative-row">
        {extra?.cover?<img src={`data:${extra.cover.mime};base64,${extra.cover.base64}`} alt={"ภาพปกคลิป "+row.id} width={72} height={108} loading="lazy"/>:
          <div className="wb-creative-placeholder">{metadata.isFetching?"กำลังโหลดภาพปก…":metadata.isError||extra?.status==="request_error"?"ดึงภาพปกไม่สำเร็จ":"TikTok ไม่ส่งภาพปก"}</div>}
        <div className="wb-product-creative-label"><strong>{name||"ไม่ทราบชื่อ Creator"}</strong>
        <small className="wb-creative-id">{row.id} · {row.productCount} สินค้า</small>
        {/^\d{16,24}$/.test(row.id)&&<a className="wb-video-link" target="_blank" rel="noopener noreferrer" href={"https://www.tiktok.com/@/video/"+row.id}>ดูบน TikTok <ExternalLink size={12}/></a>}
      </div></div></th>{productCreativeColumns.map(metric=><td key={metric}>{display(metric,row.values[metric],currency)}</td>)}</tr>;
    })}</tbody>
  </table></div><nav className="wb-creative-pagination" aria-label="หน้า Creative">
    <button type="button" className="wb-text-button" disabled={shownPage===0} onClick={()=>setPage(shownPage-1)}>ก่อนหน้า</button>
    <span>หน้า {shownPage+1} จาก {pages} · {integer.format(rows.length)} รายการ</span>
    <button type="button" className="wb-text-button" disabled={shownPage>=pages-1} onClick={()=>setPage(shownPage+1)}>ถัดไป</button>
  </nav></>;
}

const creativePartialReasons:Record<string,string>={page_limit:"จำนวนหน้ารายงานเกินขอบเขตต่อครั้ง (เรียง Cost มากไปน้อย)",time_limit:"ใช้เวลาดึงข้อมูลเกินขอบเขต",product_limit:"จำนวนสินค้าเกินขอบเขตต่อครั้ง",invalid_or_duplicate_row:"พบแถวซ้ำหรือข้อมูลไม่ถูกต้อง",campaign_product_mismatch:"ยอดรวมระดับสินค้าไม่ตรงแคมเปญ",creative_product_mismatch:"ยอดรวมระดับ Creative ไม่ตรงสินค้า",request_error:"TikTok ตอบกลับข้อผิดพลาด",no_rows:"TikTok ไม่ส่งแถวรายงาน",unsupported_content:"มีรูปแบบเนื้อหาอื่นที่ยังแยกไม่ได้"};
function ProductCreativeDetails({filters,currency,campaign}:{filters:PerformanceFilters;currency:string|null;campaign:InsightRow}){
  const {advertiserId,storeId,current}=filters;
  const query=useQuery({queryKey:["performance","product-campaign-creatives",advertiserId,storeId,current,campaign.id],
    queryFn:({signal})=>fetchProductCampaignCreatives(advertiserId,storeId,current,campaign.id,signal),
    staleTime:60_000,retry:false,refetchOnWindowFocus:false});
  const d=query.data;
  return <div className="wb-panel-padded" aria-label="Creative breakdown">
    <h3>Creative Breakdown · {campaign.name}</h3>
    <p className="wb-note">ผลรายวิดีโอจาก Product GMV Max · รวม Post ID เดียวกันโดยไม่รวม Product Card · Ad Conversion Rate = อัตรา Conversion จากคลิกโฆษณาที่ TikTok รายงาน (ไม่รวม LIVE) · “—” เมื่อไม่มีคลิก หรือไม่มีอัตราที่คำนวณรวมอย่างถูกต้องได้</p>
    {query.isError&&<><StateMessage error message={errorText(query.error)}/><button type="button" className="wb-text-button" onClick={()=>query.refetch()}>ลองใหม่</button></>}
    {!d&&!query.isError&&<StateMessage message="กำลังดึงข้อมูล Creative ของแคมเปญนี้…"/>}
    {d&&<>
      <p role="status">{d.status==="partial"?"ข้อมูลบางส่วน · ยอดอาจรวมไม่เท่ากับแคมเปญ · ลองลดช่วงวันที่":"ดึงข้อมูลครบตามรายงาน TikTok"} · สินค้าที่อ่านได้ {d.checkedPairs}/{d.totalPairs}</p>
      {d.status==="partial"&&!!d.reasons?.length&&<p className="wb-note">สาเหตุ: {d.reasons.map(reason=>creativePartialReasons[reason]??reason).join(" · ")}</p>}
      <ProductCreativeTable key={campaign.id} rows={d.creatives} filters={filters} currency={currency}/>
      {d.productCard&&<><h4>Product Card (ไม่ใช่วิดีโอ)</h4><InsightsTable rows={[{id:"product-card",name:"Product Card",values:d.productCard}]} label="รูปแบบ" columns={["spend","gmv","orders","roi","adConversionRate"]} currency={currency} tableClassName="wb-product-card-table"/></>}
    </>}
  </div>;
}

function ProductCampaigns({ filters, currency }: { filters: PerformanceFilters; currency: string | null }) {
  const { advertiserId, storeId, current } = filters;
  const [selected,setSelected]=useState<string|null>(null);
  const selectKey=`${advertiserId}:${storeId}:${current.from}:${current.to}:`;
  const query = useQuery({
    queryKey: ["performance", "product-campaigns", advertiserId, storeId, current],
    queryFn: ({ signal }) => fetchProductCampaigns(advertiserId, storeId, current, signal),
    staleTime: 45_000, refetchInterval: refreshedEvery, retry: false,
  });
  return <section className="wb-panel wb-panel-padded" aria-labelledby="product-campaigns-heading">
    <div className="wb-section-heading"><div><h2 id="product-campaigns-heading">แคมเปญ Product GMV Max</h2>
      <p>แคมเปญที่มีกิจกรรมในช่วงที่เลือก · สถานะล่าสุดตามที่ TikTok ส่งกลับ</p></div>
      {query.data && <p>{integer.format(query.data.length)} แคมเปญ</p>}</div>
    {query.isError && <StateMessage error message={errorText(query.error)} />}
    {query.data ? <><InsightsTable rows={query.data} label="แคมเปญ" columns={["gmv", "spend", "orders", "roi"]}
      tableClassName="wb-product-campaign-table" detailTitle="สถานะ / Creative" detail={row => <div>{campaignStatus[row.status] ?? (row.status || "—")} <button type="button" className="wb-text-button" aria-expanded={selected===selectKey+row.id} onClick={()=>setSelected(old=>old===selectKey+row.id?null:selectKey+row.id)}>{selected===selectKey+row.id?"ปิด Creative":"ดู Creative"}</button></div>} currency={currency} />
      {query.data.filter(row=>selected===selectKey+row.id).map(row=><ProductCreativeDetails key={selectKey+row.id} filters={filters} currency={currency} campaign={row}/>)}</> :
      !query.isError && <StateMessage message="กำลังโหลดแคมเปญ Product GMV Max…" />}
  </section>;
}
