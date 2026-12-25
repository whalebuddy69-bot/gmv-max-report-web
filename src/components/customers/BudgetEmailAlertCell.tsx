import type {BudgetEmailAlert} from "@/hooks/useBudgetEmailAlerts";
const labels={budget_90:"ใช้วงเงินแล้ว 90%",budget_exhausted:"วงเงินเต็ม · แอดถูกพัก",balance_low:"เงินใกล้หมด",balance_exhausted:"เงินหมด",payment_failed:"ชำระเงินไม่สำเร็จ"} as const;
export function BudgetEmailAlertCell({alert,stale}:{alert?:BudgetEmailAlert;stale:boolean}){
 if(!alert)return <span className="wb-customer-note">—</span>;
 const urgent=alert.kind==="budget_exhausted"||alert.kind==="balance_exhausted"||alert.kind==="payment_failed";
 return <div className="min-w-40 max-w-64 space-y-1 text-left text-xs">
  <span className={`inline-flex rounded-md px-2 py-1 font-semibold ${urgent?"bg-red-50 text-red-700":"bg-amber-50 text-amber-800"}`}>{labels[alert.kind]}</span>
  <div className="text-muted-foreground">จากอีเมล TikTok · {new Date(alert.receivedAt).toLocaleString("th-TH",{timeZone:"Asia/Bangkok",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})}</div>
  <small className="text-muted-foreground">{stale?"ข้อมูลรอบก่อน · ":""}สถานะขณะได้รับอีเมล</small>
 </div>;
}
