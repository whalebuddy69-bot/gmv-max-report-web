import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDownUp, CalendarDays, ChevronDown, ChevronRight, Search, Users, Info, Layers3 } from "lucide-react";
import { ApiError } from "@/api/client";
import { fetchCustomerReading, fetchCustomers, type CustomerDirectoryRow, type CustomerReading } from "@/api/customers";
import type { DateRange } from "@/api/performance";
import { useAuthStore } from "@/store/authStore";
import { CustomerPortfolioOverview } from "@/components/customers/CustomerPortfolioOverview";
import { MonthlyTargets } from "@/components/customers/MonthlyTargets";
import "./customers.css";
import { CustomerActivityMonitor } from "@/components/customers/CustomerActivityMonitor";

const DAY = 86_400_000, PAGE = 12, THB_PER_USD = 33;
const platforms = [{id:"tiktok",name:"TikTok"},{id:"facebook",name:"Facebook"},
  {id:"shopee",name:"Shopee"},{id:"google",name:"Google"}] as const;
type Platform = typeof platforms[number]["id"];
type DisplayCurrency = "THB" | "USD";
function supportedPlatform(value: string|null): Platform {
  return platforms.find(p=>p.id===value)?.id??"tiktok";
}
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(new Date());
const shift = (s: string, d: number) => new Date(Date.parse(s) + DAY * d).toISOString().slice(0, 10);
const exact = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && shift(s, 0) === s;
const valid = (r: DateRange) => exact(r.from) && exact(r.to) && r.to >= r.from && r.to <= shift(r.from, 30) && r.to <= today();
const thisMonth = (to = today()): DateRange => ({ from: to.slice(0, 7) + "-01", to });
const preset = (n: number) => ({ from: shift(today(), -n), to: shift(today(), -1) });
const nf = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("th-TH-u-ca-gregory", { day: "numeric", month: "short", timeZone: "UTC" });
const dateLabel = (d: string) => dateFormatter.format(new Date(d));
const money = (n: number | null | undefined, currency: string | null | undefined) => n == null ? "—" : (currency ? nf.format(n) + " " + currency : nf.format(n));
const kinds = { "net-new": "Net new", consulting: "Consulting", unclassified: "ยังไม่ระบุประเภท", unmapped: "บัญชีโฆษณาที่ยังไม่ผูก" } as const;
type Sort = "spend" | "gmv" | "change" | "name";
type Segment = "clients" | "accounts";
type Value = { data: CustomerReading | null; error?: string };
function presentCurrency(value: CustomerReading|null|undefined, unit: DisplayCurrency): CustomerReading|null {
  if(!value)return null;
  const factor = value.currency===unit ? 1 : value.currency==="USD"&&unit==="THB" ? THB_PER_USD
    : value.currency==="THB"&&unit==="USD" ? 1/THB_PER_USD : null;
  const converted=(n:number|null)=>n==null||factor==null?null:n*factor;
  return {...value,currency:unit,spend:converted(value.spend),priorSpend:converted(value.priorSpend),
    gmv:converted(value.gmv),productSpend:converted(value.productSpend),productGmv:converted(value.productGmv),
    liveSpend:converted(value.liveSpend),liveGmv:converted(value.liveGmv),
    trend:value.trend.map(p=>({...p,value:converted(p.value)}))};
}
const empty: CustomerDirectoryRow[] = [];
const errorText = (err: unknown) => err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ";
function pause(ms: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>(resolve => {
    const stop = () => { window.clearTimeout(t); signal.removeEventListener("abort", stop); resolve(); };
    const t = window.setTimeout(stop, ms);
    signal.addEventListener("abort", stop, { once: true });
  });
}
function useReadings(rows: CustomerDirectoryRow[], range: DateRange, segment: Segment, revision: number, enabled: boolean) {
  const scope = JSON.stringify([range, segment, revision]);
  const targets = rows.map(r => r.key).join(",");
  const [state, setState] = useState<{ scope: string; data: Record<string, Value> }>({ scope: "", data: {} });
  const cache = useRef(state);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    setPaused(false);
    if (cache.current.scope !== scope) {
      cache.current = { scope, data: {} };
      setState(cache.current);
    }
    if (!enabled || !rows.length) return;
    const abort = new AbortController();
    const run = async () => {
      for (const row of rows) {
        if (abort.signal.aborted) break;
        if (cache.current.data[row.key]) continue;
        let result: Value = { data: null };
        let exhausted = false;
        for (let attempt = 0; attempt < 4 && !abort.signal.aborted; attempt++) {
          try { result = { data: await fetchCustomerReading(row.key, range, abort.signal) }; break; }
          catch (error) {
            const throttle=error instanceof ApiError && (error.status===429 || error.code==="TIKTOK_MCP_THROTTLED");
            if (throttle && attempt < 3) await pause(2_500 * 2 ** attempt, abort.signal);
            else { result = { data: null, error: errorText(error) }; exhausted = throttle; break; }
          }
        }
        if (!abort.signal.aborted && cache.current.scope===scope) {
          cache.current={scope,data:{...cache.current.data,[row.key]:result}};
          setState(cache.current);
        }
        if (exhausted) {
          if (!abort.signal.aborted) setPaused(true);
          break;
        }
        await pause(850, abort.signal);
      }
    };
    void run();
    return () => abort.abort();
  }, [scope, targets, enabled]); // queue runs only for this date/segment and targeted page
  return { loaded: state.scope === scope ? state.data : {}, paused };
}
function Sparkline({ points, currency }: { points: CustomerReading["trend"]; currency: string | null }) {
  const values = points.map(p => p.value).filter((v): v is number => v != null);
  if (!values.length) return <span className="wb-customer-faded">—</span>;
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const stroke: string[] = [];
  let continued = false;
  const dots: { x: number; y: number }[] = [];
  points.forEach(({ value }, i) => {
    if (value == null) { continued = false; return; }
    const x = points.length > 1 ? 3 + 110 * i / (points.length - 1) : 56;
    const y = 28 - 24 * (value - min) / (max - min);
    stroke.push((continued ? "L" : "M") + x + " " + y); dots.push({ x, y });
    continued = true;
  });
  return <svg className="wb-customer-spark" viewBox="0 0 116 32" role="img" aria-label={points.length?"Cost ของ Ads Manager รายวัน "+dateLabel(points[0]!.date)+" ถึง "+dateLabel(points[points.length-1]!.date):"Cost ของ Ads Manager รายวัน"}>
    <title>{points.map(p => dateLabel(p.date) + ": " + money(p.value, currency)).join(" · ")}</title>
    <path d="M3 28 H113" stroke="#D8E3F8" fill="none" />
    <path d={stroke.join(" ")} fill="none" stroke="#0239e8" strokeWidth="2" strokeLinecap="round" />
    {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r="1.75" fill="#0239e8" />)}
  </svg>;
}
type Ranked = { row: CustomerDirectoryRow; value?: Value };
function sorted(rows: Ranked[], sort: Sort, asc: boolean) {
  return [...rows].sort((a, b) => {
    if (sort !== "name") {
      const av = a.value?.data?.[sort], bv = b.value?.data?.[sort];
      if (av != null && bv != null && av !== bv) return (asc ? 1 : -1) * (av - bv);
      if ((av == null) !== (bv == null)) return av == null ? 1 : -1;
    }
    return (sort === "name" && !asc ? -1 : 1) * a.row.name.localeCompare(b.row.name, "th");
  });
}
function CustomerTableRow({ item, range, rank }: { item: Ranked; range: DateRange; rank?: number }) {
  const { row, value } = item;
  const detailId = useId();
  const [open, setOpen] = useState(false);
  const d = value?.data;
  const unavailable = !value ? "ยังไม่โหลด" : value.error ? "โหลดไม่สำเร็จ" : "ไม่มีข้อมูล";
  return <>
    <tr>
      <th scope="row"><span className="wb-customer-name">{rank != null && <span className="wb-customer-rank">{rank}.</span>}{row.name}</span></th>
      <td><span className="wb-customer-type" title="รอแบ่งประเภท Seller / Creator">ยังไม่ระบุ</span></td>
      <td>{d?.spend != null ? money(d.spend,d.currency) : <span title={value?.error || unavailable} className="wb-customer-faded">{unavailable}</span>}</td>
      <td>{money(d?.priorSpend,d?.currency)}</td>
      <td className={(d?.change ?? 0) > 0 ? "wb-customer-up" : (d?.change ?? 0) < 0 ? "wb-customer-down" : ""}>
        {d?.change == null ? "—" : (d.change > 0 ? "+" : "") + nf.format(d.change) + "%"}</td>
      <td>{money(d?.productSpend,d?.currency)}</td>
      <td>{money(d?.productGmv,d?.currency)}</td>
      <td>{money(d?.liveSpend,d?.currency)}</td>
      <td>{money(d?.liveGmv,d?.currency)}</td>
      <td>{money(d?.gmv,d?.currency)}{row.mappedShops > 0 ? "" : <small>ยังไม่ผูกร้าน</small>}</td>
      <td><button type="button" className="wb-customer-company-btn" aria-expanded={open} aria-controls={detailId} onClick={() => setOpen(v => !v)}>
        <Info size={14} aria-hidden/> <span>ข้อมูลบริษัท</span>{open ? <ChevronDown size={14} aria-hidden/> : <ChevronRight size={14} aria-hidden/>}
      </button></td>
      <td><Sparkline points={d?.trend ?? []} currency={d?.currency ?? null}/></td>
    </tr>
    {open && <tr className="wb-customer-detail" id={detailId}><td colSpan={12}>
      <div className="wb-customer-sources">
        <span>ชื่อที่ใช้ในพอร์ต <strong>{row.name}</strong></span>
        <span>กลุ่มงาน <strong>{kinds[row.kind]}</strong></span>
        <span>Client Type <strong>ยังไม่จัดกลุ่ม Seller / Creator</strong></span>
        <span>แพลตฟอร์ม <strong>TikTok</strong></span>
        <span>บัญชีโฆษณา <strong>{row.accounts.length}</strong></span>
        <span>ร้านค้าที่ผูก <strong>{row.mappedShops}</strong></span>
      </div>
      <div className="wb-customer-links">
        {row.accounts.map(a => <Link key={a.id} to={"/performance?" + new URLSearchParams({advertiserId:a.id,...range})} className="wb-customer-account">{a.name} → Performance</Link>)}
      </div>
    </td></tr>}
  </>;
}
function CustomersPortfolioPage({onMonitor}:{onMonitor:()=>void}) {
  const admin = useAuthStore(s => s.user?.role === "admin");
  const [searchParams, setSearchParams] = useSearchParams();
  const initial = () => {
    const r = {from:searchParams.get("from") ?? "",to:searchParams.get("to") ?? ""};
    return valid(r) ? r : preset(7);
  };
  const [dates, setDates] = useState<DateRange>(initial), [range, setRange] = useState<DateRange>(initial);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState<Segment | null>(null);
  const [category, setCategory] = useState("all");
  const [currency, setCurrency] = useState<DisplayCurrency>(()=>searchParams.get("currency")==="USD"?"USD":"THB");
  const [platform, setPlatform] = useState<Platform>(()=>supportedPlatform(searchParams.get("platform")));
  const [sort, setSort] = useState<Sort>("spend"), [asc, setAsc] = useState(false);
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [allRankings, setAllRankings] = useState(false);
  const directory = useQuery({queryKey:["customers","directory"],queryFn:({signal})=>fetchCustomers(signal),enabled:admin&&platform==="tiktok",
    staleTime:5*60_000,retry:false});
  const entries = directory.data ?? empty;
  const clients = useMemo(()=>entries.filter(a=>a.kind!=="unmapped"),[entries]);
  const accounts = useMemo(()=>entries.filter(a=>a.kind==="unmapped"),[entries]);
  const picked = segment ?? (clients.length ? "clients" : "accounts");
  const rows = platform!=="tiktok" ? empty : picked==="clients" ? clients : accounts;
  const q = search.trim().toLocaleLowerCase("th");
  const matching = rows.filter(r => (!q || [r.name,...r.accounts.map(a=>a.name)].some(n=>n.toLocaleLowerCase("th").includes(q)))
    && (picked!=="clients" || category==="all" || r.kind===category));
  const stable = sort==="name" && !asc ? [...matching].reverse() : matching;
  const targeted = allRankings ? rows : stable.slice((page-1)*PAGE,page*PAGE);
  const { loaded, paused } = useReadings(targeted, range, picked, revision, admin && platform==="tiktok" && directory.isSuccess);
  const done = Object.keys(loaded).length;
  const targetedDone = targeted.filter(r=>loaded[r.key]).length;
  const filtered: Ranked[] = matching.map(row=>{const value=loaded[row.key];return {row,value:value?{...value,data:presentCurrency(value.data,currency)}:undefined};});
  const sortedRows = sorted(filtered,sort,asc);
  const ranks = new Map<string, number>();
  let rank=0;
  if(sort!=="name") for(const item of sortedRows) if(item.value?.data?.[sort]!=null) ranks.set(item.row.key,++rank);
  const shown = sortedRows.slice((page-1)*PAGE,page*PAGE);
  const pageCount = Math.max(1,Math.ceil(sortedRows.length/PAGE));
  const failures = Object.values(loaded).filter(x=>x.error).length;
  const compareStart = shift(range.from,-((Date.parse(range.to)-Date.parse(range.from))/DAY+1));
  if (!admin) return <section className="wb-customers" aria-label="Customers"><p role="status">เฉพาะผู้ดูแลระบบเท่านั้นที่เข้าหน้านี้ได้</p></section>;
  function applyRange(next: DateRange) {
    if (!valid(next)) { setError("เลือกช่วงที่ถูกต้อง ไม่เกิน 31 วัน และไม่เกินวันนี้"); return; }
    setError(""); setDates(next); setRange(next); setPage(1); setAllRankings(false);
    setSearchParams(new URLSearchParams({...next,platform,currency}),{replace:true});
  }
  function apply(e: FormEvent) {
    e.preventDefault();
    applyRange(dates);
  }
  const monthToDate = thisMonth();
  function choose(segment: Segment) { setSegment(segment); setPage(1); setAllRankings(false); }
  function choosePlatform(next: Platform){
    setPlatform(next);setPage(1);setSearch("");setAllRankings(false);
    setSearchParams(new URLSearchParams({...range,platform:next,currency}),{replace:true});
  }
  function chooseCurrency(next: DisplayCurrency){
    setCurrency(next);setPage(1);setSearchParams(new URLSearchParams({...range,platform,currency:next}),{replace:true});
  }
  function changeSort(key: Sort) { if (key===sort) setAsc(!asc); else {setSort(key); setAsc(key==="name");} setPage(1); }
  const header = (key: Sort, label: string) => <th scope="col" aria-sort={sort===key ? (asc?"ascending":"descending") : "none"}>
    <button type="button" onClick={()=>changeSort(key)}>{label}<ArrowDownUp size={13} aria-hidden/></button></th>;
  return <section className="wb-customers">
    <div className="wb-customer-hero"><div><span><Users size={18} aria-hidden/> CLIENT PORTFOLIO</span><h1>Customers</h1>
      <p>ภาพรวมพอร์ตลูกค้า ค่าโฆษณา และผลงานตามช่วงวันที่เลือก</p></div>
      <button type="button" className="wb-customer-back" onClick={onMonitor}>← Active Monitor</button></div>
    <div className="wb-customer-card wb-portfolio-platforms">
      <div><Layers3 size={17} aria-hidden/> <strong>Client Port</strong><small>เลือกแพลตฟอร์มเพื่อดูพอร์ต</small></div>
      <div className="wb-customer-tabs" aria-label="แพลตฟอร์มลูกค้า">{platforms.map(p=><button key={p.id} type="button" aria-pressed={platform===p.id} onClick={()=>choosePlatform(p.id)}>{p.name}</button>)}</div>
    </div>
    {platform!=="tiktok" ? <div className="wb-customer-card wb-portfolio-empty" role="status">
      <h2>พอร์ต {platforms.find(p=>p.id===platform)?.name}</h2><p>ยังไม่มีพอร์ตที่เชื่อมข้อมูลในเว็บบน Mac จึงไม่แสดงรายชื่อหรือยอดของ TikTok แทนค่ะ</p>
    </div> : <>
    <div className="wb-customer-card">
      <form onSubmit={apply} className="wb-customer-form">
        <label>ตั้งแต่<input type="date" value={dates.from} max={today()} required onChange={e=>setDates({...dates,from:e.target.value})}/></label>
        <label>ถึง<input type="date" value={dates.to} max={today()} required onChange={e=>setDates({...dates,to:e.target.value})}/></label>
        <div className="wb-customer-presets" aria-label="เลือกช่วงวันที่อย่างรวดเร็ว">
          {[7,14,30].map(n=><button type="button" key={n} onClick={()=>setDates(preset(n))}>{n} วัน</button>)}
          <button type="button" aria-pressed={range.from===monthToDate.from && range.to===monthToDate.to}
            onClick={()=>applyRange(thisMonth())}>This Month</button>
        </div>
        <button type="submit" className="wb-customer-primary"><CalendarDays size={16} aria-hidden/>ใช้วันที่</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <p className="wb-customer-note">ช่วง {dateLabel(range.from)} – {dateLabel(range.to)} เทียบ {dateLabel(compareStart)} – {dateLabel(shift(range.from,-1))} · โชว์ Ads Manager, Product GMV Max และ LIVE GMV Max แยกคอลัมน์ · ค่าที่ไม่ทราบไม่แทนด้วยศูนย์</p>
    </div>
    <CustomerPortfolioOverview range={range} customers={entries} />
    <MonthlyTargets customers={entries} platform={platform} />
    <div id="wb-customer-account-list" className="wb-customer-card">
      <div className="wb-customer-tabs">
        <button type="button" aria-pressed={picked==="clients"} onClick={()=>choose("clients")}>ลูกค้าที่ผูกบัญชี ({clients.length})</button>
        <button type="button" aria-pressed={picked==="accounts"} onClick={()=>choose("accounts")}>บัญชีที่ยังไม่ผูก ({accounts.length})</button>
      </div>
      <div className="wb-customer-controls">
        <label><Search size={16} aria-hidden/><input aria-label="ค้นหาลูกค้าหรือบัญชี" placeholder="ค้นหาชื่อ…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label>
        {picked==="clients"&&<label>ประเภท<select value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}><option value="all">ทั้งหมด</option><option value="net-new">Net new</option><option value="consulting">Consulting</option><option value="unclassified">ยังไม่ระบุ</option></select></label>}
        <label>สกุลเงิน<select value={currency} onChange={e=>chooseCurrency(e.target.value as DisplayCurrency)}><option value="THB">THB</option><option value="USD">USD</option></select></label><span className="wb-portfolio-fx">อัตราคงที่ 1 USD = 33 THB</span>
        {rows.length>PAGE && <button type="button" aria-pressed={allRankings} onClick={()=>setAllRankings(v=>!v)}>{allRankings?"หยุดโหลดอันดับทั้งหมด":"โหลดอันดับทั้งหมด"}</button>}
        {failures>0 && <button type="button" onClick={()=>setRevision(n=>n+1)}>ลองโหลดอีกครั้ง</button>}
      </div>
      {directory.isPending && <p role="status" className="wb-customer-note">กำลังโหลดบัญชีที่ได้รับสิทธิ์…</p>}
      {directory.isError && <p role="alert" className="wb-customer-note">{errorText(directory.error)} <button type="button" onClick={()=>void directory.refetch()}>ลองใหม่</button></p>}
      {directory.isSuccess && picked==="clients" && !clients.length && <p className="wb-customer-note">ยังไม่มีรายชื่อลูกค้าที่ผูกบัญชีโดยผู้ดูแล จึงไม่รวมชื่อบัญชีโฆษณาเป็นชื่อลูกค้าเองค่ะ</p>}
      {directory.isSuccess && rows.length>0 && <p role="status" className="wb-customer-note">
        {!paused && targetedDone<targeted.length ? "กำลังโหลด " + targetedDone + "/" + targeted.length + " รายการที่เลือก · " : ""}
        {"อ่านแล้ว " + done + "/" + rows.length + " · จัดอันดับเฉพาะข้อมูลที่อ่านและแปลงสกุลได้"}{failures ? " · โหลดไม่สำเร็จ " + failures + " รายการ" : ""}
      </p>}
      {shown.length>0 && <div className="wb-customer-scroll"><table className="wb-customer-table">
        <thead><tr>{header("name",picked==="clients"?"ลูกค้า":"บัญชีโฆษณา")}<th scope="col">Client Type</th>{header("spend","Ads Manager Cost")}<th scope="col">Ads Cost ช่วงก่อน</th>{header("change","เปลี่ยนแปลง")}<th scope="col">Product Spend</th><th scope="col">Product GMV</th><th scope="col">LIVE Spend</th><th scope="col">LIVE GMV</th>{header("gmv","GMV ร้านที่ผูก")}<th scope="col">Company Info</th><th scope="col">Trend · ช่วงที่เลือก</th></tr></thead>
        <tbody>{shown.map(item=><CustomerTableRow key={item.row.key} item={item} range={range} rank={ranks.get(item.row.key)}/>)}</tbody>
      </table></div>}
      {directory.isSuccess && !shown.length && rows.length>0 && <p className="wb-customer-note">ไม่พบรายการตรงกับตัวกรอง</p>}
      {pageCount>1 && <nav className="wb-customer-pagination" aria-label="หน้ารายชื่อลูกค้า"><button type="button" disabled={page<=1} onClick={()=>setPage(n=>n-1)}>ก่อนหน้า</button><span>{page} / {pageCount}</span><button type="button" disabled={page>=pageCount} onClick={()=>setPage(n=>n+1)}>ถัดไป</button></nav>}
    </div>
    </>}
  </section>;
}

export function CustomersPage(){
 const user=useAuthStore(s=>s.user);
 const [view,setView]=useState<"monitor"|"portfolio">("monitor");
 if(user?.role!=="admin")return <section className="wb-customers"><p role="status">เฉพาะผู้ดูแลระบบเท่านั้นที่เข้าหน้านี้ได้</p></section>;
 return view==="monitor"?<CustomerActivityMonitor key={user.id} userId={user.id} onPortfolio={()=>setView("portfolio")}/>:<CustomersPortfolioPage onMonitor={()=>setView("monitor")}/>;
}
