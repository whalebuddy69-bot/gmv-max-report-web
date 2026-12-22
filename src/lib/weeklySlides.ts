import type { DateRange, MetricValues, PerformanceReport, Section, WeeklyProductBreakdown } from "@/api/performance";

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const shift = (s: string, i: number) => iso(Date.parse(s) + i * DAY);
const parse = (s: string) => {
  const ms = Date.parse(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(ms) || iso(ms) !== s) throw new Error("ช่วงวันที่ไม่ถูกต้อง");
  return ms;
};
export const MAX_REPORT_DAYS = 90;

export function reportRanges(current: DateRange) {
  const days = (parse(current.to) - parse(current.from)) / DAY + 1;
  if (days < 1 || days > MAX_REPORT_DAYS) throw new Error("เลือกช่วงรายงานตั้งแต่ 1 ถึง " + MAX_REPORT_DAYS + " วัน");
  const comparison = { from: shift(current.from, -days), to: shift(current.from, -1) };
  parse(comparison.from);
  return { current, comparison, days };
}

// Legacy weekly/monthly template; the Performance export uses reportRanges.
export function weeklyRanges(current: DateRange) {
  if (parse(current.to) - parse(current.from) !== 6 * DAY) throw new Error("เลือกช่วงที่ต้องการทำ Weekly Report ให้ครบ 7 วัน แล้วกดใช้วันที่");
  const end = new Date(parse(current.to));
  const y = end.getUTCFullYear(), m = end.getUTCMonth();
  const start = Date.UTC(y, m, 1), previousStart = Date.UTC(y, m - 1, 1);
  const days = Math.min(end.getUTCDate(), (start - previousStart) / DAY);
  return {
    weekly: { current, comparison: { from: shift(current.from,-7), to: shift(current.from,-1) } },
    monthly: { current: { from: iso(start), to: iso(start + (days-1)*DAY) }, comparison: { from: iso(previousStart), to: iso(previousStart + (days-1)*DAY) } },
  };
}
export type ReportSources = Partial<Record<Section, PerformanceReport>>;
export type WeeklyInput = {
  account: string; shop: string; currency: string | null; timezone: string | null; isProvisional: boolean;
  ranges: ReturnType<typeof weeklyRanges>; week: ReportSources; month: ReportSources; breakdown?: WeeklyProductBreakdown;
};
type Bounds = { x: number; y: number; w: number; h: number };
export type ReportElement = Bounds & (
  { kind: "box"; color: string; round: boolean; funnel?: boolean } |
  { kind: "text"; text: string; size: number; color: string; bold: boolean; url?: string } |
  { kind: "picture"; data: string; url: string } |
  { kind: "line"; color: string; stroke: number; flipV: boolean } |
  { kind: "dot"; color: string }
);
export type ReportPage = { id: string; background: string; elements: ReportElement[] };
const N = "020438", B = "0239E8", BG = "F4F6FB", MUTED = "485775", LIGHT = "C7D6F8", LINE = "DCE5F7", W = "FFFFFF";
const val = (r: ReportSources, s: Section, p: "current"|"comparison", k: keyof MetricValues) => r[s]?.[p].totals[k] ?? null;
const nf = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const datef = new Intl.DateTimeFormat("th-TH", { day:"numeric", month:"short",year:"numeric",timeZone:"UTC" });
const interval = (r: DateRange) => datef.format(new Date(r.from)) + " ถึง " + datef.format(new Date(r.to));
const trunc = (v: string, n: number) => v.length > n ? v.slice(0,n-1) + "…" : v;
function coverage(r?: PerformanceReport, p?: "current"|"comparison", range?: DateRange) {
  if (!r || !p || !range) return false;
  return new Set(r[p].days.map(d=>d.date).filter(d=>d >= range.from && d <= range.to)).size === (parse(range.to)-parse(range.from))/DAY+1;
}
export function renderWeeklyReport(d: WeeklyInput) {
  const pages: ReportPage[] = [];
  let page: ReportPage;
  const box = (x:number,y:number,w:number,h:number,color:string,round=false) => {
    if (w > 0 && h > 0) page.elements.push({kind:"box",x,y,w,h,color,round});
  };
  const tx = (x:number,y:number,w:number,h:number,text:string,size=15,color=N,bold=false) => {
    page.elements.push({kind:"text",x,y,w,h,text,size,color,bold});
  };
  const init = (id:string,label:string,title:string,dates:string) => {
    page = {id,background:BG,elements:[]};
    pages.push(page);
    box(0,0,720,4,B);
    tx(40,23,640,21,"WHALEBUDDY   /   "+label,11,B,true);
    tx(40,47,640,39,title,27,N,true);
    tx(40,92,640,24,dates,12,MUTED);
  };
  const foot = (t:string) => {
    box(40,371,640,1,LINE);
    tx(40,376,640,22,t,10,MUTED);
  };
  const fmt = (k:string,v:number|null) => {
    if (v == null || !Number.isFinite(v)) return "ไม่มีข้อมูล";
    if (k === "gmv" || k === "spend") return nf.format(v) + (d.currency ? " " + d.currency : "");
    return nf.format(v) + (k === "ctr" ? "%" : k === "roi" ? " เท่า" : "");
  };
  const change = (a:number|null,b:number|null, ok:boolean) => !ok || a == null || b == null || b <= 0 ? "เทียบไม่ได้" :
      (a > b ? "↑ +" : a < b ? "↓ " : "") + nf.format((a - b)*100/b) + "%";

  const roi=(v:MetricValues)=>v.gmv!=null&&v.spend!=null&&v.spend>0?v.gmv/v.spend:null;
  const cpo=(v:MetricValues)=>v.spend!=null&&v.orders!=null&&v.orders>0?v.spend/v.orders:null;
  const keys=["gmv","spend","orders","roi","cpo"] as const;
  const labels={gmv:"ยอดขาย (GMV)",spend:"ค่าโฆษณา",orders:"ออเดอร์ SKU",roi:"ROI",cpo:"ค่าแอด / ออเดอร์"};
  const metrics=(v:MetricValues):MetricValues=>({...v,roi:roi(v),cpo:cpo(v)});
  const num=(k:string,v:number|null|undefined)=>fmt(k==="cpo"?"spend":k,v??null);
  const clean=(rows:MetricValues[])=>{
    const sum=(k:string)=>rows.length&&rows.every(v=>v[k]!=null)?rows.reduce((n,v)=>n+(v[k]??0),0):null;
    return metrics({gmv:sum("gmv"),spend:sum("spend"),orders:sum("orders")});
  };
  const kpis=(cur:MetricValues,prev?:MetricValues,complete=true,selected:readonly (typeof keys)[number][]=keys)=>{
    const width=640/selected.length;
    selected.forEach((k,i)=>{
      const x=40+i*width;
      box(x,124,width-7,77,W,true);tx(x+6,127,width-18,20,labels[k],10.5,MUTED,true);
      tx(x+6,150,width-18,25,num(k,cur[k]),14,N,true);
      if(prev)tx(x+6,176,width-18,17,change(cur[k]??null,prev[k]??null,complete),9,B,true);
    });
  };
  const wire=d.breakdown;
  const activeMonth={...d.ranges.monthly.current,to:d.ranges.weekly.current.to};
  const weekly=d.week.product,monthly=d.month.product;
  const cur=metrics(weekly?.current.totals??{}),prev=metrics(weekly?.comparison.totals??{});
  const currentDays=new Map(weekly?.current.days.map(q=>[q.date,q.values.gmv??null])??[]);
  const daySet=Array.from({length:7},(_,i)=>{const day=shift(d.ranges.weekly.current.from,i);return {day,gmv:currentDays.get(day)??null};});
  const max=Math.max(1,...daySet.map(x=>x.gmv??0));
  const peak=daySet.filter(x=>x.gmv!=null).sort((a,b)=>(b.gmv??0)-(a.gmv??0))[0];
  const source="TikTok MCP · Product GMV Max ระดับร้าน";
  const accountLine="Ads Manager (ระดับบัญชี): ค่าโฆษณา "+num("spend",val(d.week,"ads","current","spend"))+"  ·  ครั้งที่โฆษณาแสดง "+num("orders",val(d.week,"ads","current","impressions"));
  const liveLine="LIVE GMV Max (แยกจาก Product): "+num("gmv",val(d.week,"live","current","gmv"));
  const full=coverage(weekly,"current",d.ranges.weekly.current)&&coverage(weekly,"comparison",d.ranges.weekly.comparison)&&!d.isProvisional;
  init("wb_weekly","WEEKLY  /  "+trunc(d.shop,38),"ยอดขายสัปดาห์นี้และแนวโน้มรายวัน",interval(d.ranges.weekly.current)+"  |  "+interval(d.ranges.weekly.comparison));
  kpis(cur,prev,full);
  box(40,210,436,142,W,true);tx(50,214,410,20,"ยอดขายรายวัน",12,N,true);
  box(69,324,375,1,LINE);
  daySet.forEach((q,i)=>{
    const x=74+i*53;
    const h=q.gmv==null?0:Math.max(0,Math.min(73,q.gmv/max*73));
    if(h>0)box(x+8,324-h,30,h,q.day===peak?.day?B:LIGHT,true);
    tx(x-1,328,50,19,q.day.slice(-2)+(q.gmv==null?" · —":""),10,MUTED,true);
  });
  box(486,210,194,142,N,true);
  tx(495,223,173,20,"วันที่ยอดขายสูงสุดที่พบ",11,W,true);
  tx(495,247,170,23,peak?datef.format(new Date(peak.day)):"ไม่มีข้อมูล",12,W,true);
  tx(495,271,170,22,peak?num("gmv",peak.gmv):"ไม่มีข้อมูล",17,W,true);
  tx(495,309,172,31,"สัปดาห์ก่อน: "+num("gmv",prev.gmv),9.8,W);
  tx(40,351,640,17,accountLine,9,MUTED);
  foot(source+"  ·  "+liveLine+(full?"":"  ·  บางวันยังไม่ครบ"));
  function table(y:number, heads:string[], rows:string[][], widths:number[]) {
    box(40,y,640,22,N,true);
    let x=40;
    heads.forEach((h,i)=>{const w=widths[i]??75;tx(x+3,y,w-5,22,h,9.3,W,true);x+=w;});
    rows.forEach((r,i)=>{
      const yy=y+24+i*20;
      box(40,yy,640,19,i%2?BG:W,true);
      let x=40;
      r.forEach((v,j)=>{const w=widths[j]??75;tx(x+3,yy,w-5,19,trunc(v,j===0&&w>=170?40:30),9.4,N,i===rows.length-1&&v==="รวม");x+=w;});
    });
  }
  const monthDays=new Map(monthly?.current.days.map(q=>[q.date,q.values])??[]);
  const count=(parse(activeMonth.to)-parse(activeMonth.from))/DAY+1;
  const monthlyRows:string[][]=[];
  for(let i=0;i<count;i+=7){
    const days=Array.from({length:Math.min(7,count-i)},(_,j)=>shift(activeMonth.from,i+j));
    const vals=days.map(day=>monthDays.get(day));
    const covered=vals.every(v=>v!==undefined);
    const group:MetricValues=covered?clean(vals.filter((v):v is MetricValues=>v!==undefined)):{};
    monthlyRows.push([days[0]?.slice(-2)+"–"+days.at(-1)?.slice(-2)+(covered?"":" · ไม่ครบ"),...keys.map(k=>num(k,group[k]))]);
  }
  const mt=metrics(monthly?.current.totals??{});
  monthlyRows.push(["รวม",...keys.map(k=>num(k,mt[k]))]);
  init("wb_monthly","MONTHLY  /  "+trunc(d.shop,38),"ยอดสะสมรายเดือนและผลงานรายช่วง",interval(activeMonth));
  kpis(mt);
  table(216,["ช่วงวันที่","ยอดขาย","ค่าโฆษณา","SKU","ROI","ค่าแอด / ออเดอร์"],monthlyRows,[129,112,108,88,83,120]);
  foot(source+"  ·  แบ่งทุก 7 วันจากต้นเดือน  ·  วันที่ขาดไม่แทนเป็นศูนย์");
  init("wb_products","PRODUCT GMV MAX  /  "+trunc(d.shop,33),"สินค้า 3 อันดับแรกตามยอดขาย",interval(activeMonth));
  kpis(metrics(wire?.productTotals??{}),undefined,true,["gmv","spend","orders","roi"]);
  table(233,["สินค้า","ยอดขาย","ค่าโฆษณา","SKU","ROI"],(wire?.products??[]).map(p=>[p.name,num("gmv",p.grossRevenue),num("spend",p.cost),num("orders",p.orders),num("roi",roi({gmv:p.grossRevenue,spend:p.cost}))]),[264,105,105,80,86]);
  if(!wire?.products.length)tx(42,270,636,30,"ไม่มีอันดับสินค้าที่ตรวจสอบได้ในช่วงนี้",14,MUTED,true);
  foot("TikTok MCP · ตาราง Products · ขอบเขตต่างจากรายงานระดับร้าน ไม่ควรนำยอดสองตารางมาบวก");
  init("wb_creatives","CREATIVES  /  "+trunc(d.shop,38),"Product Card และคลิปที่สร้างยอดขายสูงสุด",interval(activeMonth));
  kpis(metrics(wire?.cardTotals??{}),undefined,true,["gmv","spend","orders","cpo"]);
  table(233,["Post ID","บัญชี TikTok","ยอดขาย","ค่าโฆษณา","SKU"],(wire?.posts??[]).map(p=>[p.id,p.name??"ไม่ทราบบัญชี",num("gmv",p.gmv),num("spend",p.spend),num("orders",p.orders)]),[141,198,107,107,87]);
  if(wire?.creativeStatus!=="complete")tx(42,270,636,34,"ข้อมูลชิ้นงานไม่ครบ จึงยังไม่แสดงยอดรวม Product Card และอันดับคลิป",13,MUTED,true);
  else if(!wire.posts.length)tx(42,270,636,34,"ไม่พบคลิปที่มียอดขายในช่วงนี้",13,MUTED,true);
  foot("TikTok MCP · Product Card แยกจาก Video · รวมวิดีโอตาม Post ID");
  // Keep the original four slides in order; LIVE uses only store-scoped LIVE data.
  const liveWeek=d.week.live,liveMonth=d.month.live;
  const liveWeeklyTotals=metrics(liveWeek?.current.totals??{});
  const liveMonthlyTotals=metrics(liveMonth?.current.totals??{});
  const liveByDay=new Map(liveWeek?.current.days.map(q=>[q.date,q.values.gmv??null])??[]);
  const liveDays=daySet.map(({day})=>({day,gmv:liveByDay.get(day)??null}));
  const liveMax=Math.max(1,...liveDays.map(x=>x.gmv??0));
  const livePeak=liveDays.filter(x=>x.gmv!=null&&(x.gmv??0)>0).sort((a,b)=>(b.gmv??0)-(a.gmv??0))[0];
  init("wb_live","LIVE GMV MAX  /  "+trunc(d.shop,34),"ยอดขาย LIVE สัปดาห์นี้และยอดสะสมเดือน",interval(d.ranges.weekly.current));
  kpis(liveWeeklyTotals);
  table(210,["ช่วงรายงาน","ยอดขาย LIVE","ค่าโฆษณา","ออเดอร์ SKU","ROI","ค่าแอด / ออเดอร์"],[
    ["สัปดาห์นี้ · 7 วัน",...keys.map(k=>num(k,liveWeeklyTotals[k]))],
    ["สะสมเดือน · "+count+" วัน",...keys.map(k=>num(k,liveMonthlyTotals[k]))],
  ],[137,110,103,87,82,121]);
  box(40,281,436,83,W,true);
  tx(50,283,410,20,"ยอดขาย LIVE รายวันในสัปดาห์ที่เลือก",11.5,N,true);
  box(69,344,375,1,LINE);
  liveDays.forEach((q,i)=>{
    const x=74+i*53;
    const h=q.gmv==null?0:Math.max(0,Math.min(36,q.gmv/liveMax*36));
    if(h>0)box(x+8,344-h,30,h,q.day===livePeak?.day?B:LIGHT,true);
    tx(x-1,347,50,15,q.day.slice(-2)+(q.gmv==null?" · —":""),9,MUTED,true);
  });
  box(486,281,194,83,N,true);
  tx(495,288,174,16,"วันที่ยอดขาย LIVE สูงสุดที่พบ",9.8,W,true);
  tx(495,306,173,18,livePeak?datef.format(new Date(livePeak.day)):"ไม่พบวันที่มียอดขาย",10,W,true);
  tx(495,325,174,29,livePeak?num("gmv",livePeak.gmv):"—",15,W,true);
  const liveFooter="TikTok MCP · LIVE GMV Max ระดับร้าน · ยอดสะสม: "+interval(activeMonth);
  foot(liveFooter+(d.isProvisional?" · ตัวเลขวันนี้ยังเปลี่ยนได้":" · — = ไม่มีข้อมูล"));
  return pages;
}
