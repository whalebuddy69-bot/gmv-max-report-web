import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowDownRight, ChartNoAxesCombined, Target, Wallet } from "lucide-react";
import type { CustomerDirectoryRow } from "@/api/customers";
import { fetchPerformanceAccount, fetchPerformanceReport, fetchPerformanceStores, type DateRange } from "@/api/performance";
import { targetProgress, totalInSameCurrency } from "@/lib/portfolioOverview";
import { CustomerLiveCreators } from "./CustomerLiveCreators";
import { fetchMonthlyTargets } from "./MonthlyTargets";

const number = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const formatDay = new Intl.DateTimeFormat("th-TH-u-ca-gregory", { day: "numeric", month: "short", timeZone: "UTC" });
const money = (value: number | null | undefined, currency: string | null | undefined) =>
  value == null || !currency ? "—" : number.format(value) + " " + currency;
const displayTotal = (value: ReturnType<typeof totalInSameCurrency>) => money(value?.amount, value?.currency);
const message = (error: unknown) => error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ";

export function CustomerPortfolioOverview({ range, customers }: { range: DateRange; customers: CustomerDirectoryRow[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [focused, setFocused] = useState("");
  const [confirmedTargetKey, setConfirmedTargetKey] = useState("");
  const [shopsByAccount, setShopsByAccount] = useState<Record<string, string>>({});
  const accounts = useMemo(() => [...new Map(customers.flatMap(customer =>
    customer.accounts.map(account => [account.id, account] as const))).values()]
    .sort((a, b) => a.name.localeCompare(b.name, "th")), [customers]);
  const selected = accounts.filter(account => picked.includes(account.id));
  const ids = selected.map(account => account.id);
  const focus = ids.includes(focused) ? focused : ids[0] ?? "";
  const month = range.to.slice(0, 7);
  const monthRange = { from: month + "-01", to: range.to };
  const sameRange = range.from === monthRange.from;
  const targets = useQuery({
    queryKey: ["customer-targets", month], queryFn: ({ signal }) => fetchMonthlyTargets(signal, month),
    enabled: ids.length > 0, retry: false, staleTime: 60_000,
  });
  const targetRows = selected.map(({ id }) => targets.data?.entries.find(t => t.key === "account:" + id));
  const targetCount = targetRows.filter(row => row != null).length;
  const targetTotal = totalInSameCurrency(targetRows.map(row => ({ amount: row?.amount, currency: row?.currency })));
  // Legacy targets have no KPI field. Only compare after explicitly confirming this exact set.
  const targetKey = JSON.stringify([month, ids, targetRows.map(row => [row?.amount, row?.currency])]);
  const targetsAreAdsCost = targetTotal !== null && confirmedTargetKey === targetKey;
  const needsMonthCost = targetsAreAdsCost && !sameRange;
  const readings = useQuery({
    queryKey: ["customers", "portfolio-cost", ids, range, needsMonthCost],
    enabled: ids.length > 0, retry: false, staleTime: 120_000,
    queryFn: async ({ signal }) => {
      const values: { id: string; currency: string | null; spend: number | null; monthSpend: number | null; error?: string }[] = [];
      for (const id of ids) {
        if (signal.aborted) throw signal.reason;
        try {
          const info = await fetchPerformanceAccount(id, signal);
          const request = (current: DateRange) => fetchPerformanceReport({ advertiserId: id, storeId: "", current, comparison: current }, "ads", signal);
          const report = await request(range);
          const spend = report.current.totals.spend ?? null;
          const monthSpend = sameRange ? spend : needsMonthCost ? (await request(monthRange).catch(() => null))?.current.totals.spend ?? null : null;
          values.push({ id, currency: info.currency, spend, monthSpend });
        } catch (error) {
          if (signal.aborted) throw error;
          values.push({ id, currency: null, spend: null, monthSpend: null, error: message(error) });
        }
      }
      return values;
    },
  });
  const byAccount = new Map((readings.data ?? []).map(row => [row.id, row]));
  const readCount = (readings.data ?? []).filter(row => row.spend != null && row.currency).length;
  const total = totalInSameCurrency(ids.map(id => ({ amount: byAccount.get(id)?.spend, currency: byAccount.get(id)?.currency })));
  const monthTotal = totalInSameCurrency(ids.map(id => ({ amount: byAccount.get(id)?.monthSpend, currency: byAccount.get(id)?.currency })));
  const progress = targetsAreAdsCost ? targetProgress(monthTotal, targetTotal) : null;
  const stores = useQuery({
    queryKey: ["customers", "portfolio-stores", focus],
    queryFn: ({ signal }) => fetchPerformanceStores(focus, signal),
    enabled: Boolean(focus), retry: false, staleTime: 120_000,
  });
  const store = stores.data?.find(shop => shop.id === shopsByAccount[focus]);
  const creatorScope = shopsByAccount[focus] === "0"
    ? { id: "0", name: "Creator LIVE · " + (selected.find(a => a.id === focus)?.name ?? "") } : store;
  const shopReports = useQuery({
    queryKey: ["customers", "portfolio-shop", focus, store?.id, range],
    enabled: Boolean(focus && store), retry: false, staleTime: 120_000,
    queryFn: async ({ signal }) => {
      const filters = { advertiserId: focus, storeId: store!.id, current: range, comparison: range };
      const read = (section: "product" | "live") => fetchPerformanceReport(filters, section, signal);
      const product = await read("product").catch(() => null);
      const live = await read("live").catch(() => null);
      return { product, live };
    },
  });
  const gmvCurrency = byAccount.get(focus)?.currency;
  const toggle = (id: string) => setPicked(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]);
  return <section className="wb-customer-card wb-portfolio-overview" aria-labelledby="wb-portfolio-overview-heading">
    <header className="wb-portfolio-overview-heading">
      <div>
        <span className="wb-portfolio-eyebrow">TIKTOK · AD ACCOUNT MANAGEMENT</span>
        <h2 id="wb-portfolio-overview-heading">Portfolio Overview</h2>
        <p>บัญชีที่เลือกในมุมมองนี้ · {formatDay.format(new Date(range.from))} – {formatDay.format(new Date(range.to))}</p>
      </div>
      <a className="wb-customer-back" href="#wb-customer-account-list">ดูตารางบัญชีทั้งหมด <ArrowDownRight size={15} aria-hidden /></a>
    </header>

    <details className="wb-portfolio-scope">
      <summary>เลือกบัญชีที่ทีมดูแล ({ids.length})</summary>
      <p>เลือกเฉพาะบัญชีที่ต้องการรวมในหน้านี้ ไม่เปลี่ยนสิทธิ์หรือข้อมูลลูกค้า</p>
      <div className="wb-portfolio-account-options">
        {accounts.map(account => <label key={account.id}><input type="checkbox" checked={ids.includes(account.id)}
          onChange={() => toggle(account.id)} /> {account.name}</label>)}
      </div>
    </details>

    <div className="wb-portfolio-kpis">
      <article>
        <span><Wallet size={17} aria-hidden /> Ads Manager Cost</span>
        <strong>{displayTotal(total)}</strong>
        <p>{!ids.length ? "เลือกบัญชีเพื่อดู Cost" : readings.isFetching ? "กำลังโหลดบัญชีที่เลือก…" :
          total ? "Cost ของบัญชีที่เลือกในช่วงนี้" : "ไม่รวมยอดถ้าข้อมูลไม่ครบหรือคนละสกุลเงิน · อ่านได้ " + readCount + "/" + ids.length}</p>
      </article>
      <article>
        <span><Target size={17} aria-hidden /> Monthly Target</span>
        <strong>{displayTotal(targetTotal)}</strong>
        <p>{!ids.length ? "เลือกบัญชีเพื่อดู Target" : targets.isError ? "โหลด Target ไม่ได้" : targets.isPending ? "กำลังโหลด Target…" :
          targetTotal ? (targetsAreAdsCost ? "เป้าค่าแอด · " : "เป้าระดับบัญชี ยังไม่ระบุประเภท · ") + month : "มี Target " + targetCount + "/" + ids.length + " บัญชี · ไม่รวมเป้าระดับร้านหรือคนละสกุล"}</p>
      </article>
      <article>
        <span><ChartNoAxesCombined size={17} aria-hidden /> เทียบเป้ารายเดือน</span>
        <strong>{progress == null ? "—" : number.format(progress) + "%"}</strong>
        <p>Cost สะสมตั้งแต่ต้นเดือนถึงวันที่เลือก ÷ Target ของเดือน {month}</p>
      </article>
    </div>
    {targetTotal && <p className="wb-portfolio-overview-note"><label>
      <input type="checkbox" checked={targetsAreAdsCost} onChange={event => setConfirmedTargetKey(event.target.checked ? targetKey : "")} />
      ยืนยันว่า Target ของบัญชีที่เลือกเป็นเป้า Ads Manager Cost (ไม่ใช่ยอดขาย)
    </label></p>}
    {selected.length > 0 && <div className="wb-portfolio-by-account">
      <div className="wb-customer-scroll"><table className="wb-customer-table" aria-label="Cost และ Target ของบัญชีที่เลือก">
        <thead><tr><th>บัญชีโฆษณา</th><th>Ads Manager Cost</th><th>Monthly Target</th><th>รายงาน</th></tr></thead>
        <tbody>{selected.map(a => {
          const d = byAccount.get(a.id);
          const t = targets.data?.entries.find(row => row.key === "account:" + a.id);
          return <tr key={a.id}><th scope="row">{a.name}</th><td title={d?.error}>{money(d?.spend, d?.currency)}</td>
            <td>{money(t?.amount, t?.currency)}</td><td><Link to={"/performance?" + new URLSearchParams({ ...range, advertiserId: a.id, view: "ads" })}>ดู Performance</Link></td></tr>;
        })}</tbody>
      </table></div>

      <div className="wb-customer-controls">
        <label>บัญชีสำหรับดู GMV Max <select value={focus} onChange={event => setFocused(event.target.value)}>
          {selected.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select></label>
        <label>ขอบเขต GMV Max <select value={creatorScope?.id ?? ""} onChange={event => setShopsByAccount(prev => ({ ...prev, [focus]: event.target.value }))}>
          <option value="">{stores.isFetching ? "กำลังโหลดร้าน…" : "เลือกร้านที่ผูกกับบัญชี"}</option>
          <option value="0">Creator LIVE (ไม่อิงร้าน)</option>
          {stores.data?.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
        </select></label>
      </div>
      {stores.isError && <p className="wb-customer-note" role="alert">โหลดรายชื่อร้านไม่ได้: {message(stores.error)}</p>}
    </div>}
    {creatorScope?.id !== "0" && <div className="wb-portfolio-breakdown" aria-label="แยกตามแหล่งข้อมูลโฆษณา">
      {(["product", "live"] as const).map(section => {
        const data = shopReports.data?.[section]?.current.totals;
        return <div key={section}><strong>{section === "product" ? "Product" : "LIVE"} GMV Max</strong>
          <span>Cost {money(data?.spend, gmvCurrency)}</span><span>GMV {money(data?.gmv, gmvCurrency)}</span></div>;
      })}
    </div>}
    <p className="wb-portfolio-overview-note">{creatorScope?.id === "0"
      ? "โหมด Creator LIVE ใช้รายงานของครีเอเตอร์ ไม่รวมตัวเลขของร้าน" : store
      ? shopReports.isFetching ? "กำลังอ่าน Product และ LIVE GMV Max ของร้านที่เลือก…"
        : "GMV Max เฉพาะร้าน " + store.name + " · ขีดคือไม่พบข้อมูล ไม่ใช่ศูนย์"
      : "เลือกร้านเพื่อดู Product และ LIVE GMV Max · แยกจาก Ads Manager และไม่รวมเป็นยอดเดียว"}</p>
    {creatorScope && <CustomerLiveCreators key={JSON.stringify([focus, creatorScope.id, range])} account={focus} shop={creatorScope}
      range={range} currency={gmvCurrency} />}
  </section>;
}
