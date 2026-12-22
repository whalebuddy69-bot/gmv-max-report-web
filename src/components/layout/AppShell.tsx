import { NavLink, Outlet } from "react-router-dom";
import { Activity, ChartNoAxesCombined, CreditCard, LayoutDashboard, SlidersHorizontal, Store, Users } from "lucide-react";
import logo from "@/assets/whalebuddy-logo.png";
import { useAuthStore } from "@/store/authStore";
import { UserMenu } from "./UserMenu";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/performance", label: "TikTok", icon: Activity, end: false },
  { to: "/organic-content", label: "Organic Content", icon: LayoutDashboard, end: false },
  { to: "/meta", label: "Meta", icon: ChartNoAxesCombined, end: false },
  { to: "/billing", label: "Billing", icon: CreditCard, end: false },
  { to: "/customers", label: "Customers", icon: Users, end: false },
  ...(import.meta.env.VITE_WB_MAC_SHOP_INSIGHTS === "1"
    ? ([{ to: "/shop-insights", label: "Shop Insights", icon: Store, end: false }] as const)
    : []),
  { to: "/", label: "รายงานภาพรวม", icon: LayoutDashboard, end: true },
  // "วิเคราะห์เอง" (/analysis) is hidden until the builder UI exists
  { to: "/stores", label: "ร้านค้า", icon: Store, end: false },
  { to: "/automation", label: "Automation", icon: SlidersHorizontal, end: false },
] as const;

export function AppShell() {
  const isAdmin = useAuthStore(state => state.user?.role === "admin");
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-white px-3 py-2.5 sm:flex-nowrap sm:px-5">
        <NavLink to={isAdmin ? "/performance" : "/"} className="shrink-0 p-1">
          <img className="h-5 w-auto" src={logo} alt="Whalebuddy" width={704} height={119} />
        </NavLink>

        <nav aria-label="เมนูหลัก" className="order-3 flex w-full flex-wrap items-center gap-1 sm:order-none sm:w-auto">
          {NAV_ITEMS.filter(item => isAdmin || (item.to !== "/performance" && item.to !== "/organic-content" && item.to !== "/meta" && item.to !== "/customers" && item.to !== "/billing" && item.to !== "/shop-insights")).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex min-h-10 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm transition-colors sm:min-h-0 sm:px-3",
                  isActive
                    ? "bg-secondary font-semibold text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                )
              }
            >
              <item.icon className="h-4 w-4" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto shrink-0">
          <UserMenu />
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
