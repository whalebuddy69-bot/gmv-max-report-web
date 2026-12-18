import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { ArrowUpRight, FileSpreadsheet } from "lucide-react";
import { parseCreativeReportDates, validCreativeReportDates } from "@/lib/creativeAuthorization";
import type { readCreativeAuthorizationWorkbook } from "@/lib/creativeAuthorizationWorkbook";
import "./creativeAuthorization.css";

const integer = new Intl.NumberFormat("en-US");
const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const statusTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const pageSize = 100;
const blank = { from: "", to: "", checked: "" };

export function CreativeAuthorizationPanel({ shop }: { shop: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState(blank);
  const [report, setReport] = useState<{
    data: Awaited<ReturnType<typeof readCreativeAuthorizationWorkbook>>;
    dates: typeof blank;
  } | null>(null);
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
    setDraft({ ...(selected && parseCreativeReportDates(selected.name) || blank), checked: "" });
    setReport(null);
    setConfirmed(false);
    setError("");
  }

  async function load(event: FormEvent) {
    event.preventDefault();
    if (!file || !confirmed || busy) return;
    if (!validCreativeReportDates(draft.from, draft.to)) {
      setError("ตรวจสอบวันที่เริ่มต้นและสิ้นสุดของรายงานอีกครั้ง");
      return;
    }
    if (draft.checked && (!Number.isFinite(Date.parse(draft.checked + "+07:00")) || Date.parse(draft.checked + "+07:00") > Date.now())) {
      setError("ตรวจสอบวันที่และเวลา Export จาก TikTok อีกครั้ง");
      return;
    }
    setBusy(true);
    setError("");
    setReport(null);
    try {
      const { readCreativeAuthorizationWorkbook } = await import("@/lib/creativeAuthorizationWorkbook");
      const data = await readCreativeAuthorizationWorkbook(file);
      setAll(false);
      setPage(0);
      setReport({ data, dates: draft });
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setError(/[\u0E00-\u0E7F]/.test(message) ? message : "เปิดไฟล์ไม่ได้ กรุณา Export ไฟล์ Creatives .xlsx จาก TikTok ใหม่");
    } finally {
      setBusy(false);
    }
  }

  const sold = report?.data.rows.filter(row => (row.revenue ?? 0) > 0) ?? [];
  const visible = all ? report?.data.rows ?? [] : sold;
  const pageRows = visible.slice(page * pageSize, (page + 1) * pageSize);
  const money = (amount: number | null, currency: string | null) =>
    amount == null ? "—" : decimal.format(amount) + (currency ? " " + currency : "");

  return <section className="wb-panel wb-panel-padded wb-creative-authorization" aria-labelledby="creative-auth-title">
    <div className="wb-section-heading">
      <div>
        <h2 id="creative-auth-title">คลิปที่ต้องขอสิทธิ์ใหม่</h2>
        <p>GMV Max → Creatives · ข้อมูล ณ วันที่รายงาน · ร้าน {shop}</p>
      </div>
      <FileSpreadsheet size={23} aria-hidden />
    </div>
    <form onSubmit={load} aria-label="นำเข้ารายงานสิทธิ์คลิป">
      <fieldset disabled={busy} className="wb-creative-upload">
        <label className="wb-field">ไฟล์ Creatives จาก TikTok
          <input type="file" accept=".xlsx" ref={fileInput} onChange={selectFile} />
        </label>
        {file && <>
          <label className="wb-field">รายงานเริ่มต้น<input required type="date" value={draft.from}
            onChange={event => setDraft({ ...draft, from: event.target.value })} /></label>
          <label className="wb-field">รายงานสิ้นสุด<input required type="date" value={draft.to}
            onChange={event => setDraft({ ...draft, to: event.target.value })} /></label>
          <label className="wb-field">เวลา Export จาก TikTok (เวลาไทย ถ้าทราบ)<input type="datetime-local" value={draft.checked}
            onChange={event => setDraft({ ...draft, checked: event.target.value })} /></label>
          <label className="wb-creative-confirm"><input type="checkbox" checked={confirmed} required
            onChange={event => setConfirmed(event.target.checked)} /> ยืนยันว่าไฟล์มาจากร้าน {shop}</label>
          <button className="wb-primary" type="submit">{busy ? "กำลังอ่านไฟล์…" : "อ่านรายงาน"}</button>
        </>}
      </fieldset>
    </form>
    {error && <p className="wb-filter-error" role="alert">{error}</p>}
    {!report && <p className="wb-freshness">ใช้ไฟล์ .xlsx ภาษาอังกฤษของร้านที่เลือก ไฟล์จะถูกอ่านในเบราว์เซอร์บน Mac นี้</p>}
    {report && <>
      <div className="wb-creative-summary">
        <div role="status">
          <strong>{integer.format(sold.length)} คลิปที่ขายได้</strong> · {integer.format(report.data.rows.length)} คลิปที่เคยรันและต้องขอสิทธิ์
          <p>ช่วงรายงาน {report.dates.from} ถึง {report.dates.to} · เวลาตรวจสถานะตามไฟล์ {report.dates.checked
            ? statusTime.format(new Date(report.dates.checked + "+07:00")) + " (เวลา Export ที่ระบุ)"
            : "ไฟล์ไม่ได้ระบุ"}</p>
        </div>
        <label><input type="checkbox" checked={all} onChange={event => { setAll(event.target.checked); setPage(0); }} /> ดูทุกคลิปที่เคยรัน</label>
      </div>
      {(report.data.ambiguous > 0 || report.data.impreciseIds > 0) && <p className="wb-freshness">
        {report.data.ambiguous > 0 && `ข้าม ${integer.format(report.data.ambiguous)} คลิปที่สถานะหรือตัวเลขซ้ำขัดกัน · `}
        {report.data.impreciseIds > 0 && `ข้าม ${integer.format(report.data.impreciseIds)} แถวที่ Video ID ไม่ได้อยู่ในรูปข้อความเต็ม`}
      </p>}
      {visible.length > 0 ? <div className="wb-creative-table" tabIndex={0} role="region" aria-label="ตารางคลิปที่ต้องขอสิทธิ์ใหม่">
        <table>
          <thead><tr><th scope="col">Video ID</th><th scope="col">Creator</th><th scope="col">สถานะจาก TikTok</th>
            <th scope="col" aria-sort="descending">Gross revenue</th><th scope="col">Orders</th>
            <th scope="col">Cost</th><th scope="col">ROI</th><th scope="col">Ad impressions</th></tr></thead>
          <tbody>{pageRows.map(row => <tr key={row.id}>
            <th scope="row">{row.handle ? <a className="wb-video-link" href={`https://www.tiktok.com/@${row.handle}/video/${row.id}`}
              target="_blank" rel="noreferrer">{row.id} <ArrowUpRight size={14} aria-hidden /></a> : row.id}</th>
            <td>{row.handle ? "@" + row.handle : "—"}</td>
            <td><span className="wb-creative-status">{row.status}</span></td>
            <td>{money(row.revenue, row.currency)}</td>
            <td>{row.orders == null ? "—" : integer.format(row.orders)}</td>
            <td>{money(row.cost, row.currency)}</td>
            <td>{row.roi == null ? "—" : decimal.format(row.roi)}</td>
            <td>{row.impressions == null ? "—" : integer.format(row.impressions)}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="wb-freshness">ไม่พบคลิปตามตัวกรองนี้จากไฟล์ที่เลือก</p>}
      {visible.length > pageSize && <nav className="wb-creative-summary" aria-label="หน้าของตารางคลิป">
        <button type="button" className="wb-refresh" disabled={page === 0} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
        <span>{integer.format(page * pageSize + 1)}–{integer.format(page * pageSize + pageRows.length)} จาก {integer.format(visible.length)} คลิป</span>
        <button type="button" className="wb-refresh" disabled={(page + 1) * pageSize >= visible.length} onClick={() => setPage(page + 1)}>ถัดไป</button>
      </nav>}
      <p className="wb-freshness">อ่าน {integer.format(report.data.scanned)} แถว · เรียงจากยอดขายสูงสุด · ROI แสดงค่าที่ TikTok รายงาน ถ้าคลิปมีหลายสินค้าและไม่มี ROI รวมจะแสดง —</p>
    </>}
  </section>;
}
