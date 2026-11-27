import { useQuery } from "@tanstack/react-query";
import { Bell, RefreshCw, TriangleAlert } from "lucide-react";
import { fetchLineHealth, type LineHealth } from "@/api/lineHealth";
import { automationAccessDenied } from "./CreatorOverviewDashboard";
import { Button } from "@/components/ui/button";

export function lineDeliverySummary(data: LineHealth, now: number) {
  const at = Date.parse(data.checkedAt), age = now - at;
  const fresh = (value: string | null, maximumAge: number) => {
    const timestamp = value === null ? NaN : Date.parse(value), elapsed = now - timestamp;
    return Number.isFinite(now) && Number.isFinite(timestamp) && elapsed >= -2000 && elapsed <= maximumAge;
  };
  if (!Number.isFinite(age) || age < -2000 || age > 120_000) return { warning: true, title: "ข้อมูล LINE เก่าหรือเวลาไม่ถูกต้อง · ยังยืนยันการส่งไม่ได้" };
  if ((data.quota.checkedAt !== null || data.quota.state !== "UNAVAILABLE") && !fresh(data.quota.checkedAt, 180_000))
    return { warning: true, title: "ข้อมูลโควตา LINE เก่าหรือเวลาไม่ถูกต้อง · ยังยืนยันการส่งไม่ได้" };
  if (data.quota.state === "EXHAUSTED") return { warning: true, title: "LINE ส่งแจ้งเตือนไม่ได้ · โควตาถึงเพดาน" };
  if (data.quota.errorCode === "LINE_AUTH_ERROR" || data.quota.errorCode === "LINE_PERMISSION_ERROR")
    return { warning: true, title: "LINE ส่งแจ้งเตือนไม่ได้ · ต้องตรวจสิทธิ์การเชื่อมต่อ" };
  if (data.quota.state === "UNAVAILABLE") return { warning: true, title: "ยังตรวจโควตา LINE ไม่ได้ · ไม่ยืนยันว่าข้อความส่งสำเร็จ" };
  if (!fresh(data.worker.lastCompletedAt, 180_000) || data.worker.lastErrorCode !== null ||
    (data.worker.lastStartedAt !== null && (!Number.isFinite(Date.parse(data.worker.lastStartedAt)) || Date.parse(data.worker.lastStartedAt) > now + 2000)) ||
    (data.worker.inProgress && !fresh(data.worker.lastStartedAt, 180_000)))
    return { warning: true, title: "ระบบส่ง LINE ต้องตรวจสอบ · ไม่ยืนยันว่าคิวเดินปกติ" };
  if (data.clients.some(client => !client.recipientReady)) return { warning: true, title: "LINE บางบัญชียังไม่มีผู้รับที่พร้อม" };
  if (data.deliveries.pending > 0) return { warning: true, title: "LINE มีข้อความรอส่ง · กำลังตรวจและลองใหม่ตามเงื่อนไข" };
  if (data.deliveries.unconfirmed > 0) return { warning: true, title: "LINE มีผลการส่งเดิมที่ยังยืนยันไม่ได้" };
  if (data.deliveries.expired > 0) return { warning: true, title: "LINE มีข้อความเดิมหมดเวลารอส่ง" };
  return { warning: false, title: "LINE พร้อมรับคำขอแจ้งเตือน" };
}

export function LineDeliveryHealth({ userId }: { userId: number }) {
  const query = useQuery({ queryKey: ["automation", "line-health", userId], queryFn: ({ signal }) => fetchLineHealth(signal),
    gcTime: 0, retry: false, staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true,
    refetchInterval: state => automationAccessDenied(state.state.error) ? false : 60_000 });
  if (automationAccessDenied(query.error)) return null;
  const data = query.data;
  const summary = query.isError || !data ? { warning: true, title: query.isPending ? "กำลังตรวจการแจ้งเตือน LINE…" : "ยังตรวจ LINE ไม่ได้ · ไม่ใช่หลักฐานว่าส่งสำเร็จ" }
    : lineDeliverySummary(data, Date.now());
  const number = new Intl.NumberFormat("th-TH");
  const checkedAt = data ? Date.parse(data.checkedAt) : NaN;
  const checkedAtText = Number.isFinite(checkedAt) ? new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit",
  }).format(new Date(checkedAt)) : "—";
  return <section aria-label="สถานะการแจ้งเตือน LINE" role={summary.warning ? "status" : undefined}
    className={`min-w-0 rounded-lg border px-3 py-2 text-xs ${summary.warning ? "border-amber-300 bg-amber-50 text-amber-950" : "border-border bg-card text-muted-foreground"}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">{summary.warning ? <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> : <Bell className="h-4 w-4 shrink-0" aria-hidden />}
        <span className="font-medium">{summary.title}</span></div>
      <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" disabled={query.isFetching} onClick={() => void query.refetch()}>
        <RefreshCw className="mr-1 h-3 w-3" aria-hidden />ตรวจ LINE</Button>
    </div>
    {data && !query.isError && <p className="mt-1 tabular-nums">{data.quota.used !== null && <>ใช้ {number.format(data.quota.used)}{data.quota.limit !== null ? ` / ${number.format(data.quota.limit)}` : ""} ข้อความ · </>}
      รอส่ง {number.format(data.deliveries.pending)} · ยืนยันการส่งไม่ได้ {number.format(data.deliveries.unconfirmed)} · หมดเวลารอส่ง {number.format(data.deliveries.expired)} · ตรวจล่าสุด {checkedAtText} น.</p>}
    <p className="mt-1 opacity-80">สถานะ LINE แยกจากการเพิ่มงบ · ดูสถานะ Auto และเหตุผลรายบัญชีในตาราง ไม่รื้อประวัติที่จบแล้วมาส่งซ้ำ</p>
  </section>;
}
