import { z } from "zod";
import { http, request } from "./client";

export type Section = "ads" | "product" | "live";
export type AdsComparisonBasis="current-campaigns"|"all-account";
export const DEFAULT_ADS_COMPARISON_BASIS:AdsComparisonBasis="all-account";
export type DateRange = { from: string; to: string };
export type PerformanceFilters = {
  advertiserId: string;
  storeId: string;
  current: DateRange;
  comparison: DateRange;
};

const option = z.object({ id: z.string(), name: z.string() });
const values = z.record(z.number().nullable());
const period = z.object({
  totals: values,
  sourceRoiComplete:z.boolean().optional(),
  days: z.array(z.object({ date: z.string(), values })),
});
const creatorClip=z.object({url:z.string(),publishedOn:z.string(),views:z.number()});
const creatorProfile=z.object({
  profileUrl:z.string(),verifiedPostUrl:z.string(),checkedOn:z.string(),source:z.literal("manual"),
  followerText:z.string(),followerCount:z.number().nullable(),approximate:z.boolean(),uncertainty:z.number(),
  medianViews:z.number().nullable(),clipCount:z.number().nullable(),viewsSource:z.enum(["public-clip-sample","manual-median"]).nullable(),
  clips:z.array(creatorClip),
});
export type StoredCreatorProfile=z.infer<typeof creatorProfile>;
export type CreatorProfileInput=Pick<StoredCreatorProfile,"profileUrl"|"verifiedPostUrl"|"checkedOn"|"followerText"|"clips">&{
  verified:true; manualMedian:number|null; manualCount:number|null;
};
export function saveCreatorProfile(advertiserId:string,storeId:string,proof:string,data:CreatorProfileInput){
  return request(creatorProfile,"Creator Tier",()=>http.put("/performance/creator-profile",{proof,data},{params:{advertiserId,storeId}}));
}
const creatorFollowers = z.union([
  z.object({ status: z.literal("available"), source: z.literal("tiktok-one"),
    followersCount: z.number().int().nonnegative(), checkedAt: z.string().datetime() }),
  z.object({ status: z.enum(["not_connected", "identity_unverified", "not_found", "unavailable"]) }),
]);
export type CreatorFollowers = z.infer<typeof creatorFollowers>;
export function getCreatorFollowers(advertiserId: string, storeId: string, proof: string) {
  return request(creatorFollowers, "TikTok One", () => http.get("/performance/creator-followers", {
    params: { advertiserId, storeId },
    headers: { "X-Creator-Profile-Proof": proof },
  }));
}
const entry = z.object({
  profile:creatorProfile.nullish(),profileProof:z.string().optional(),profileHandle:z.string().optional(),
  id: z.string(), name: z.string(), grossRevenue: z.number().nullable(),
  orders: z.number().nullable(), cost: z.number().nullable(), impressions: z.number().nullish(),
  videoId: z.string().regex(/^\d{1,24}$/).nullish(),
  videoCount: z.number().int().nonnegative().optional(),
  campaignCount: z.number().int().nonnegative().optional(),
});
const report = z.object({ current: period, comparison: period, fetchedAt: z.string().datetime(),cohortCount:z.number().int().positive().optional() });
const ranks = z.object({
  products: z.array(entry), creators: z.array(entry),
  deliveredClips:z.array(z.object({creatorId:z.string(),name:z.string(),postId:z.string().regex(/^\d{1,24}$/),campaignCount:z.number(),cost:z.number(),grossRevenue:z.number().nullable()})).optional(),
  creatorStatus: z.enum(["available", "partial", "unavailable"]),
  creatorCoverage: z.object({ completed: z.number().int().nonnegative(), total: z.number().int().nonnegative(), unidentifiedVideos: z.number().int().nonnegative().optional() }).optional(),
  fetchedAt: z.string().datetime(),
});

export type PerformanceReport = z.infer<typeof report>;
export type RankEntry = z.infer<typeof entry>;
export type MetricValues = z.infer<typeof values>;

export async function fetchPerformanceAccounts(signal: AbortSignal) {
  const response = await request(z.object({ accounts: z.array(option) }), "Performance Accounts",
    () => http.get("/performance/accounts", { signal }));
  return response.accounts;
}

export function fetchPerformanceAccount(advertiserId: string, signal: AbortSignal) {
  return request(z.object({ currency: z.string().nullable(), timezone: z.string().nullable() }), "Performance Account",
    () => http.get(`/performance/accounts/${advertiserId}`, { signal }));
}

export async function fetchPerformanceStores(advertiserId: string, signal: AbortSignal) {
  const response = await request(z.object({ stores: z.array(option) }), "Performance Stores",
    () => http.get("/performance/stores", { signal, params: { advertiserId } }));
  return response.stores;
}

export function fetchPerformanceReport(filters: PerformanceFilters, section: Section, signal: AbortSignal, includeLiveViews = false, useProductStoreGrain = false,includeAdsCommerce=false,adsCampaignIds?:string[]) {
  return request(report, "Performance Report", () => http.get("/performance/report", {
    signal, timeout: includeLiveViews||adsCampaignIds ? 120_000 : undefined,
    params: {
      section, liveViews: section === "live" ? includeLiveViews ? "1" : "0" : undefined, advertiserId: filters.advertiserId, storeId: section === "ads" ? undefined : filters.storeId,
      ...filters.current, compareFrom: filters.comparison.from, compareTo: filters.comparison.to,
      productGrain: section === "product" && useProductStoreGrain ? "store" : undefined,
      adsCommerce:section==="ads"&&includeAdsCommerce?"1":undefined,
      adsCampaignIds:section==="ads"&&adsCampaignIds?.length?adsCampaignIds.join(","):undefined,
    },
  }));
}

export function fetchProductRankings(advertiserId: string, storeId: string, current: DateRange, signal: AbortSignal, includeCreators = true, profiles=false) {
  return request(ranks, "Product Rankings", () => http.get("/performance/rankings", {
    signal, timeout: 120_000, params: { advertiserId, storeId, ...current, includeCreators: includeCreators ? 1 : 0,profiles:profiles?1:0 },
  }));
}

const accountPeriod = z.object({
  totals: values, days:z.array(z.object({date:z.string(),values})).optional(), adsMetrics:values.optional(),
  sources: z.object({ ads: values, product: values, live: values }),
  coverage: z.object({ ads: z.boolean(), product: z.number(), live: z.number(), stores: z.number() }),
  sourceRoiComplete:z.object({product:z.boolean(),live:z.boolean()}).optional(),
});
const accountSummary = z.object({ current: accountPeriod, comparison: accountPeriod, fetchedAt: z.string().datetime(),adsComparisonBasis:z.enum(["current-campaigns","all-account"]).optional(),adsCohortCount:z.number().int().nonnegative().nullable().optional() });
const campaign = option.extend({ values });
const adsCampaign = campaign.extend({ objective: z.string(), upperFunnel: z.boolean() });
const creative = campaign.extend({ videoId: z.string().regex(/^\d{1,24}$/).nullable() });
const productCampaign = campaign.extend({ status: z.string() });

export function fetchAccountSummary(filters: PerformanceFilters, signal: AbortSignal,adsComparisonBasis:AdsComparisonBasis=DEFAULT_ADS_COMPARISON_BASIS) {
  return request(accountSummary, "Account Summary", () => http.get("/performance/account-summary", {
    signal, timeout: 120_000, params: {
      advertiserId: filters.advertiserId, ...filters.current,
      compareFrom: filters.comparison.from, compareTo: filters.comparison.to,adsComparisonBasis,
    },
  }));
}

export const adsCampaignStatusLimit=120;
const adsCampaignStatus=z.object({id:z.string(),status:z.enum(["active","inactive","pending","enabled_unknown","unknown"]),
  operationStatus:z.string().nullable(),secondaryStatus:z.string().nullable()});
export type AdsCampaignStatus=z.infer<typeof adsCampaignStatus>;
export function fetchAdsCampaignStatuses(advertiserId:string,ids:string[],signal:AbortSignal){
  return request(z.object({statuses:z.array(adsCampaignStatus),checkedAt:z.string().datetime().nullable(),incomplete:z.boolean()}),
    "Campaign Status",()=>http.get("/performance/ads/campaign-statuses",{params:{advertiserId,ids:ids.join(",")},signal}));
}

export async function fetchAdsCampaignCatalog(advertiserId: string, current: DateRange, signal: AbortSignal,includeRevenue=false) {
  return request(z.object({
    campaigns: z.array(adsCampaign),
    catalogComplete: z.boolean().optional(),
    reportComplete: z.boolean().optional(),
  }), "Ads Campaigns", () => http.get("/performance/ads/campaigns", { signal, params: { advertiserId, ...current,revenue:includeRevenue?"1":undefined } }));
}

const adsCampaignActivityMetrics = ["spend", "impressions", "clicks", "conversions", "videoViews",
  "views2s", "views6s", "completedViews", "reach"] as const;

// Keep historical exports on a list of report rows, even when the API includes an account-wide catalog.
export async function fetchAdsCampaigns(advertiserId: string, current: DateRange, signal: AbortSignal,includeRevenue=false) {
  const result = await fetchAdsCampaignCatalog(advertiserId, current, signal,includeRevenue);
  if (result.reportComplete === false) throw new Error("TikTok ไม่ส่งตัวเลขรายงานแคมเปญในช่วงนี้");
  return result.campaigns.filter(row => adsCampaignActivityMetrics.some(metric => (row.values[metric] ?? 0) > 0));
}

export function fetchAdsFunnel(advertiserId: string, current: DateRange, signal: AbortSignal) {
  return request(z.object({ values }), "Ads Funnel", () =>
    http.get("/performance/ads/funnel", { signal, params: { advertiserId, ...current } })).then(data => data.values);
}

export function fetchAdsAdvertisedVideos(advertiserId: string, current: DateRange, campaignId: string, signal: AbortSignal) {
  return request(z.object({ count: z.number().int().nonnegative() }), "Videos Advertised", () =>
    http.get("/performance/ads/advertised-videos", { signal, params: { advertiserId, ...current, campaignId } }));
}

const creativeCover = z.object({
  mime: z.enum(["image/jpeg", "image/png"]),
  base64: z.string().min(1).max(1_398_104).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  width: z.number().int().min(1).max(4096), height: z.number().int().min(1).max(4096),
});
export type StaticCreativeCover=z.infer<typeof creativeCover>;
export function fetchPublicCreativeCover(advertiserId:string,postId:string,signal:AbortSignal){
  return request(z.object({cover:creativeCover.nullable()}),"Creative cover",()=>http.get("/performance/ads/public-post-cover",{params:{advertiserId,postId},signal,timeout:28_000}));
}
const creativeCoverGroup = z.object({
  status: z.enum(["confirmed", "unconfirmed"]),
  cachedAt: z.string().datetime().optional(),
  clips: z.array(z.object({
    rank: z.number().int().min(1).max(3),
    link: z.string().regex(/^https:\/\/www\.tiktok\.com\/@\/video\/\d{16,24}$/).nullable(),
    cover: creativeCover.nullable(),
  })).max(3),
});
const creativeCovers = z.object({ ads: creativeCoverGroup, product: creativeCoverGroup });
export type CreativeCovers = z.infer<typeof creativeCovers>;

export function fetchCreativeCovers(filters: PerformanceFilters, signal: AbortSignal, section?:Section) {
  const { advertiserId, storeId, current } = filters;
  return request(creativeCovers, "Creative Breakdown", () => http.get("/performance/creative-covers", {
    signal, timeout: 33_000, params: { advertiserId, storeId:storeId||undefined, ...current, section },
  }));
}

export type CreativeMaterial = "VIDEO" | "IMAGE" | "INSTANT_PAGE";

export function fetchAdsCreatives(advertiserId: string, current: DateRange, page: number, material: CreativeMaterial, signal: AbortSignal, campaignId?: string, coverMode?: "none" | "only",includeRevenue=false) {
  return request(z.object({ creatives: z.array(creative.extend({link:z.string().regex(/^https:\/\/www\.tiktok\.com\/@\/video\/\d{16,24}$/).nullish(),cover:creativeCover.nullish()})), total: z.number(), page: z.number(), pages: z.number() }), "Ads Creatives", () =>
    http.get("/performance/ads/creatives", { signal, params: { advertiserId, ...current, page, material, campaignId, coverMode,revenue:includeRevenue?"1":undefined } }));
}

export async function fetchProductCampaigns(advertiserId: string, storeId: string, current: DateRange, signal: AbortSignal) {
  const data = await request(z.object({ campaigns: z.array(productCampaign) }), "Product Campaigns", () =>
    http.get("/performance/product/campaigns", { signal, params: { advertiserId, storeId, ...current } }));
  return data.campaigns;
}

export function fetchProductRepresentativeCovers(advertiserId:string,storeId:string,ids:string[],signal:AbortSignal,productIds?:string[]){
  return request(z.object({clips:z.array(z.object({id:z.string(),cover:creativeCover.nullable(),creatorName:z.string().optional(),status:z.literal("request_error").optional()}))}),"Product Creator Covers",
    ()=>http.get("/performance/product/representative-covers",{params:{advertiserId,storeId,ids:ids.join(","),productIds:productIds?.length?productIds.join(","):undefined},signal,timeout:35_000}));
}

const productCampaignCreatives=z.object({campaignId:z.string(),status:z.enum(["complete","partial"]),
  checkedPairs:z.number().int().nonnegative(),totalPairs:z.number().int().nonnegative(),reasons:z.array(z.string()).optional(),
  creatives:z.array(z.object({id:z.string(),name:z.string(),productCount:z.number().int().positive(),productIds:z.array(z.string()).optional(),values})),
  productCard:values.nullable(),
});
export function fetchProductCampaignCreatives(advertiserId:string,storeId:string,current:DateRange,campaignId:string,signal:AbortSignal){
  return request(productCampaignCreatives,"Product Campaign Creatives",()=>http.get("/performance/product/campaign-creatives",{
    params:{advertiserId,storeId,...current,campaignId},signal,timeout:110_000,
  }));
}

const weeklyTotals=z.object({gmv:z.number().nullable(),spend:z.number().nullable(),orders:z.number().nullable()});
const weeklyBreakdown=z.object({
  products:z.array(entry), productTotals:weeklyTotals, cardTotals:weeklyTotals.nullable(),
  posts:z.array(weeklyTotals.extend({id:z.string().regex(/^\d{1,24}$/),name:z.string().nullable()})),
  creativeStatus:z.enum(["partial","complete"]), checkedPairs:z.number().int(),totalPairs:z.number().int(),
});
export type WeeklyProductBreakdown=z.infer<typeof weeklyBreakdown>;
export function fetchWeeklyProductBreakdown(advertiserId:string,storeId:string,range:DateRange,signal:AbortSignal) {
  return request(weeklyBreakdown,"Weekly Product Breakdown",()=>http.get("/performance/weekly-product-breakdown",{
    params:{advertiserId,storeId,...range},signal,timeout:120_000,
  }));
}
