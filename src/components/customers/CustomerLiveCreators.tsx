import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getLiveDaily, type LiveCreatorDay } from "@/api/liveDaily";
import type { DateRange } from "@/api/performance";
import { creatorReportWindows, rollupLiveCreators } from "@/lib/portfolioLiveCreators";

const fmt = new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 });
const amount = (number: number | null) => number == null ? "—" : fmt.format(number);
export function CustomerLiveCreators({ account, shop, range, currency }: {
  account: string; shop: { id: string; name: string }; range: DateRange; currency?: string | null;
}) {
  const [requested, setRequested] = useState(false);
  const windows = creatorReportWindows(range);
  const isCreatorScope = shop.id === "0";
  const report = useQuery({
    queryKey: ["customers", "portfolio-live-creators", account, shop.id, range],
    enabled: (requested || isCreatorScope) && windows.length > 0,
    staleTime: 120_000, retry: false,
    queryFn: async ({ signal }) => {
      const rows: LiveCreatorDay[] = [];
      const failed: DateRange[] = [];
      for (const window of windows) {
        try {
          rows.push(...(await getLiveDaily(account, shop.id, window, signal)).rows);
        } catch (e) {
          if (signal.aborted) throw e;
          failed.push(window);
          if (failed.length === windows.length) throw e;
        }
      }
      return { creators: rollupLiveCreators(rows), failed };
    },
  });
  const creators = report.data?.creators ?? [];
  const total = (field: "spend" | "gmv" | "orders") => creators.length > 0 && creators.every(row => row[field] !== null)
    ? creators.reduce((sum, row) => sum + (row[field] ?? 0), 0) : null;
  const spend = total("spend"), gmv = total("gmv"), orders = total("orders");
  const roi = spend !== null && spend > 0 && gmv !== null ? gmv / spend : null;
  return <section className="wb-portfolio-live-creators" aria-labelledby="wb-portfolio-live-creators-heading">
    <header className="wb-portfolio-overview-heading">
      <div><h3 id="wb-portfolio-live-creators-heading">LIVE GMV Max ตามครีเอเตอร์</h3>
      <p>{shop.name} · {range.from} ถึง {range.to}</p></div>
      <button type="button" className="wb-customer-primary" disabled={report.isFetching}
        onClick={() => requested || isCreatorScope ? void report.refetch() : setRequested(true)}>
        {report.isFetching ? "กำลังโหลดครีเอเตอร์…" : (requested || isCreatorScope) ? "โหลดใหม่" : "ดูรายครีเอเตอร์"}
      </button>
    </header>
    <p className="wb-customer-note">รวมตามบัญชี TikTok ที่ผูกกับแคมเปญ LIVE ไม่ใช่ยอดขายทั้งช่อง · ชื่อที่อ่านเพิ่มอิงรายละเอียดแคมเปญปัจจุบัน · ROI คำนวณจาก GMV รวม ÷ Cost รวม</p>
    {isCreatorScope && <p className="wb-customer-note">ดึงอัตโนมัติจาก TikTok LIVE GMV Max · ยอดขายและ SKU รวมทุกร้านในแคมเปญ Creator LIVE ที่เลือก</p>}
    {windows.length === 0 && <p role="status">เลือกช่วงวันที่ไม่เกิน 31 วันเพื่อดูรายงานครีเอเตอร์</p>}
    {report.isError && <p role="alert">โหลดรายงาน LIVE ไม่สำเร็จ: {report.error instanceof Error ? report.error.message : "กรุณาลองใหม่"}</p>}
    {report.data?.failed.length ? <p role="status">TikTok ส่งข้อมูลมาไม่ครบ แสดงเฉพาะช่วงที่อ่านได้</p> : null}
    {report.data && creators.length === 0 && <p role="status">TikTok ไม่คืนรายการไลฟ์ในช่วงที่เลือก</p>}
    {isCreatorScope && creators.length > 0 && <div className="wb-portfolio-breakdown" aria-label="สรุปยอด Creator LIVE">
      <div><strong>{report.data?.failed.length ? "รวมช่วงที่อ่านได้" : "รวม Creator LIVE"}</strong>
        <span>Cost {amount(spend)}{currency ? " " + currency : ""}</span>
        <span>Gross Revenue {amount(gmv)}{currency && gmv !== null ? " " + currency : ""}</span></div>
      <div><span>ออเดอร์ (SKU) {amount(orders)}</span>
        <span>ROI {roi == null ? "—" : amount(roi) + "×"}</span></div>
    </div>}
    {creators.length > 0 && <div className="wb-customer-scroll"><table className="wb-customer-table" aria-label="ยอด LIVE ตามครีเอเตอร์">
      <thead><tr><th>ครีเอเตอร์ / บัญชี TikTok</th><th>วันที่มีข้อมูล</th><th>Cost{currency ? " (" + currency + ")" : ""}</th>
        <th>GMV{currency ? " (" + currency + ")" : ""}</th><th>ออเดอร์ (SKU)</th><th>ROI</th></tr></thead>
      <tbody>{creators.map(row => <tr key={row.key}>
        <th scope="row">{row.creator ?? (row.isUnknown ? "TikTok ไม่ระบุครีเอเตอร์" : "TikTok ไม่ส่งชื่อบัญชี")}
          {row.identityKind && <small>{row.identityKind === "shop" ? "บัญชี TikTok ของร้าน" : "บัญชีครีเอเตอร์ที่ผูกกับแคมเปญ"}</small>}
          {row.provisional && <small>รวมวันนี้ · ยังไม่ปิดยอด</small>}</th>
        <td>{fmt.format(row.days)}</td><td>{amount(row.spend)}</td>
        <td>{amount(row.gmv)}</td>
        <td>{amount(row.orders)}</td>
        <td>{row.roi == null ? "—" : amount(row.roi) + "×"}</td>
      </tr>)}</tbody>
    </table></div>}
  </section>;
}
