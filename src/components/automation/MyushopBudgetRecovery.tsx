import { useEffect, useId, useRef, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { MYUSHOP_CAP_CLIENT_ID } from "@/api/automationBudget";
import { confirmMyushopRecovery, fetchMyushopRecoveryStatus, type MyushopRecoveryStatus, type MyushopRecoveryTuple } from "@/api/myushopBudgetRecovery";
import { ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";

export const myushopRecoveryKey = (userId: number) => ["automation", "budget-recovery-status", userId, MYUSHOP_CAP_CLIENT_ID] as const;
const maxReviewAge = 60_000;

function exactTuple(status: Exclude<MyushopRecoveryStatus, { state: "UNAVAILABLE" }>): MyushopRecoveryTuple {
  return { recoveryId: status.recoveryId, oldOperationId: status.oldOperationId, oldCampaignId: status.oldCampaignId, newCampaignId: status.newCampaignId };
}

export function sameMyushopRecovery(a: MyushopRecoveryTuple, b: MyushopRecoveryTuple) {
  return a.recoveryId === b.recoveryId && a.oldOperationId === b.oldOperationId &&
    a.oldCampaignId === b.oldCampaignId && a.newCampaignId === b.newCampaignId;
}

export function currentMyushopRecovery(status: MyushopRecoveryStatus | undefined, readAt: number, now: number, attempted: MyushopRecoveryTuple | null) {
  const age = now - readAt;
  if (!status || (status.state !== "AVAILABLE" && status.state !== "STAGED") ||
    readAt <= 0 || !Number.isFinite(age) || age < 0 || age > maxReviewAge) return null;
  const tuple = exactTuple(status);
  return attempted && !sameMyushopRecovery(attempted, tuple) ? null : tuple;
}

function refreshBudgetViews(queries: QueryClient, userId: number) {
  return Promise.all(["budget-status", "cap-status", "budget-auto-status", "budget-auto-overview"].map(view =>
    queries.invalidateQueries({ queryKey: ["automation", view, userId, MYUSHOP_CAP_CLIENT_ID] }),
  ));
}

export function MyushopBudgetRecoveryDetails({ userId }: { userId: number }) {
  const key = myushopRecoveryKey(userId);
  const queries = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchMyushopRecoveryStatus(signal),
    retry: false, gcTime: 0, staleTime: 0,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const checkboxId = useId();
  const busy = useRef(false);
  const attempted = useRef<MyushopRecoveryTuple | null>(null);
  const [acknowledged, setAcknowledged] = useState<{ tuple: MyushopRecoveryTuple; readAt: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [mustCheck, setMustCheck] = useState(false);
  const [notice, setNotice] = useState("");
  const [expiredRead, setExpiredRead] = useState<number | null>(null);

  const data = query.isSuccess ? query.data : undefined;
  const reviewable = data?.state === "AVAILABLE" || data?.state === "STAGED";
  const readAt = query.dataUpdatedAt;
  useEffect(() => {
    if (!reviewable || readAt <= 0) return;
    const remaining = readAt + maxReviewAge + 1 - Date.now();
    if (remaining <= 0) return;
    const timeout = window.setTimeout(() => setExpiredRead(readAt), remaining);
    return () => window.clearTimeout(timeout);
  }, [reviewable, readAt]);
  const expired = reviewable && (expiredRead === readAt || Date.now() - readAt > maxReviewAge);
  const ready = currentMyushopRecovery(data, query.dataUpdatedAt, Date.now(), attempted.current);
  const checked = ready !== null && acknowledged !== null && acknowledged.readAt === query.dataUpdatedAt &&
    sameMyushopRecovery(ready, acknowledged.tuple);
  const canConfirm = checked && !mustCheck && !pending && !query.isFetching;

  async function check() {
    if (busy.current) return;
    setAcknowledged(null);
    const checked = await query.refetch();
    if (!checked.isSuccess || !checked.data) return;
    const next = checked.data;
    if (attempted.current && (next.state === "UNAVAILABLE" || !sameMyushopRecovery(attempted.current, exactTuple(next)))) {
      setNotice("สถานะยังไม่ตรงกับรายการที่ยืนยันไว้ ระบบจะไม่ส่งรายการอื่นแทน");
      return;
    }
    setMustCheck(false);
    setNotice("");
    if (next.state === "QUARANTINED") void refreshBudgetViews(queries, userId);
  }

  async function confirm() {
    if (busy.current || !canConfirm) return;
    const latest = queries.getQueryState<MyushopRecoveryStatus>(key);
    const snapshot = latest?.status === "success" && latest.fetchStatus === "idle" && latest.dataUpdatedAt === acknowledged?.readAt
      ? currentMyushopRecovery(latest.data, latest.dataUpdatedAt, Date.now(), attempted.current) : null;
    if (!ready || !snapshot || !sameMyushopRecovery(snapshot, ready)) {
      setMustCheck(true);
      setAcknowledged(null);
      setNotice("รายการที่ตรวจไว้หมดอายุหรือเปลี่ยนไป กรุณาตรวจสถานะอีกครั้ง");
      return;
    }
    busy.current = true;
    attempted.current = snapshot;
    setPending(true);
    setAcknowledged(null);
    setNotice("");
    try {
      await confirmMyushopRecovery(snapshot);
      queries.setQueryData<MyushopRecoveryStatus>(key, { clientId: MYUSHOP_CAP_CLIENT_ID, state: "QUARANTINED", ...snapshot });
      void refreshBudgetViews(queries, userId);
    } catch {
      setMustCheck(true);
      setNotice("ยังยืนยันผลการกู้คืนไม่ได้ กรุณาตรวจผลรายการเดิมก่อน ระบบจะไม่ส่งซ้ำให้อัตโนมัติ");
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  const denied = query.error instanceof ApiError && [401, 403, 404].includes(query.error.status ?? 0);
  return <div className="space-y-2 pb-2 text-xs">
    {query.isPending ? <p role="status">กำลังตรวจรายการเดิม…</p>
      : query.isError ? <p role="status">{denied ? "ยังตรวจรายการกู้คืนไม่ได้จากบัญชีนี้" : "ยังอ่านสถานะรายการเดิมไม่ได้"}</p>
      : data?.state === "QUARANTINED" ? <>
        <p role="status" className="font-medium">กู้คืนให้แคมเปญใหม่แล้ว · ยังไม่ได้เปิด Auto Budget Increase</p>
        <p>รายการเดิมยังคงสถานะไม่ทราบผล ไม่ได้ส่งปรับงบซ้ำ คุณเปิด Auto ของแคมเปญใหม่ได้แยกต่างหากเมื่อระบบตรวจพร้อม</p>
      </> : data?.state === "UNAVAILABLE" ? <p role="status">ยังไม่มีรายการกู้คืนที่ยืนยันได้ ระบบจะไม่ปลดล็อกหรือส่งคำสั่งซ้ำ</p>
      : data && <>
        <p>รายการปรับงบเดิมยังไม่ทราบผล แยกรายการนี้ออกเพื่อให้แคมเปญใหม่ตรวจเงื่อนไขเปิด Auto ได้ โดยไม่ส่งคำสั่งเดิมซ้ำ ไม่เปลี่ยนงบ และไม่เปิด Auto ให้เอง</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
          <dt>Campaign ID เดิม</dt><dd className="break-all font-mono">{data.oldCampaignId}</dd>
          <dt>Campaign ID ใหม่</dt><dd className="break-all font-mono">{data.newCampaignId}</dd>
        </dl>
        {expired && <p role="status">ข้อมูลตรวจสอบหมดอายุ · กดตรวจสถานะการกู้คืนล่าสุดก่อนรับทราบอีกครั้ง</p>}
        <label htmlFor={checkboxId} className="flex items-start gap-2">
          <input id={checkboxId} type="checkbox" className="mt-0.5 accent-primary"
            disabled={ready === null || mustCheck || pending || query.isFetching}
            checked={checked}
            onChange={(event) => setAcknowledged(event.target.checked && ready ? { tuple: ready, readAt: query.dataUpdatedAt } : null)} />
          รับทราบว่าผลของคำสั่งเดิมยังไม่ยืนยัน และต้องเปิด Auto ของแคมเปญใหม่แยกต่างหาก
        </label>
        <Button type="button" size="sm" className="min-h-10" disabled={!canConfirm} onClick={() => void confirm()}>
          {pending ? "กำลังตรวจการกู้คืน…" : data.state === "STAGED" ? "ยืนยันกู้คืนรายการเดิมต่อ" : "ยืนยันกู้คืนให้แคมเปญใหม่"}
        </Button>
      </>}
    {notice && <p role="status">{notice}</p>}
    {!denied && data?.state !== "QUARANTINED" && <Button type="button" variant="ghost" size="sm" className="min-h-10"
      disabled={pending || query.isFetching} onClick={() => void check()}>
      {mustCheck ? "ตรวจผลรายการเดิม" : "ตรวจสถานะการกู้คืนล่าสุด"}
    </Button>}
  </div>;
}

/** The caller already lazy-mounts this inside Myushop's open Auto controls. */
export function MyushopBudgetRecovery({ userId }: { userId: number }) {
  const heading = useId();
  return <section aria-labelledby={heading} className="mt-3 rounded-md border px-2.5 text-foreground">
    <h4 id={heading} className="py-2 text-xs font-medium">ตรวจรายการปรับงบเดิม</h4>
    <MyushopBudgetRecoveryDetails userId={userId} />
  </section>;
}
