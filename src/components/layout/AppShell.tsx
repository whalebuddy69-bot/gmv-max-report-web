import { NavLink, Outlet } from "react-router-dom";
import { Activity, ChartNoAxesCombined, CreditCard, LayoutDashboard, SlidersHorizontal, Store, Users, ShieldCheck } from "lucide-react";
import logo from "@/assets/whalebuddy-logo.png";
import { useAuthStore } from "@/store/authStore";
import { UserMenu } from "./UserMenu";
import { cn } from "@/lib/utils";
import {useCustomerActivity,useCustomerFocus} from "@/hooks/useCustomerActivity";
import {focusedAlertState,focusedAlertLabel} from "@/lib/customerActivity";
import {useDataHealthObserver,useDataHealth} from "@/hooks/useDataHealth";
import {healthTone} from "@/lib/dataHealth";

const NAV_ITEMS = [
  { to: "/performance", label: "TikTok", icon: Activity, end: false },
  { to: "/meta", label: "Meta", icon: ChartNoAxesCombined, end: false },
  { to: "/customers", label: "Ad Active", icon: Users, end: false },
  { to: "/billing", label: "Billing", icon: CreditCard, end: false },
  { to: "/organic-content", label: "Organic Content", icon: LayoutDashboard, end: false },
  { to: "/data-health", label: "Data Health", icon: ShieldCheck, end: false },
  ...(import.meta.env.VITE_WB_MAC_SHOP_INSIGHTS === "1"
    ? ([{ to: "/shop-insights", label: "Shop Insights", icon: Store, end: false }] as const)
    : []),
  { to: "/", label: "รายงานภาพรวม", icon: LayoutDashboard, end: true },
  // "วิเคราะห์เอง" (/analysis) is hidden until the builder UI exists
  { to: "/stores", label: "ร้านค้า", icon: Store, end: false },
  { to: "/automation", label: "Automation", icon: SlidersHorizontal, end: false },
] as const;

export function AppShell() {
  const user=useAuthStore(state=>state.user);
  const isAdmin=user?.role==="admin";
  useDataHealthObserver(isAdmin?user.id:undefined);
  const health=useDataHealth();
  const healthErrors=health.filter(r=>healthTone(r,Date.now())==="error").length;
  const healthWarnings=health.filter(r=>r.issues.some(i=>i.tone==="warning")&&healthTone(r,Date.now())!=="error").length;
  const {focused}=useCustomerFocus(isAdmin?user.id:undefined);
  const {q:activity}=useCustomerActivity(isAdmin?user.id:undefined,isAdmin&&focused.length>0);
  const alert=focusedAlertState(activity.data?.accountRows,focused,activity.isError);
  const warning=focused.length>0&&(alert.kind==="stale"||alert.kind==="unavailable");
  const red=alert.kind==="fresh"&&(alert.count??0)>0;
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <header className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-white px-3 py-2.5 shadow-sm sm:px-5 2xl:flex-nowrap">
        <NavLink to={isAdmin ? "/performance" : "/"} className="shrink-0 rounded-lg p-1.5 outline-none transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring">
          <img className="h-6 w-auto" src={logo} alt="Whalebuddy" width={704} height={119} />
        </NavLink>

        <nav aria-label="เมนูหลัก" className="order-3 flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted/70 p-1.5 scrollbar-thin 2xl:order-none 2xl:w-auto 2xl:flex-1">
          {NAV_ITEMS.filter(item => isAdmin || (item.to !== "/data-health" && item.to !== "/performance" && item.to !== "/organic-content" && item.to !== "/meta" && item.to !== "/customers" && item.to !== "/billing" && item.to !== "/shop-insights")).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-3 py-2 text-[13px] font-medium outline-none transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                  isActive
                    ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
                    : "text-foreground/75 hover:border-border hover:bg-white hover:text-primary hover:shadow-sm",
                )
              }
            >
              <item.icon className="h-4 w-4 shrink-0" aria-hidden />
              {item.label}
              {item.to==="/data-health"&&(healthErrors+healthWarnings)>0&&<span className={cn("rounded-full px-1.5 text-xs font-bold",healthErrors?"bg-red-600 text-white":"bg-amber-100 text-amber-800")} aria-label={(healthErrors+healthWarnings)+" รายงานควรตรวจสอบ"}>{healthErrors+healthWarnings}</span>}
              {item.to==="/customers"&&(red||warning)&&<span className={cn("inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1 text-xs font-bold",warning?"bg-amber-100 text-amber-800":"bg-red-600 text-white")} aria-label={focusedAlertLabel(alert)} title={focusedAlertLabel(alert)}>{warning?"!":alert.count}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto shrink-0 rounded-xl border border-border bg-white p-0.5">
          <UserMenu />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
