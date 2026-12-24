import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Navigate, RouterProvider, createBrowserRouter } from "react-router-dom";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppShell } from "@/components/layout/AppShell";
import { RequireAuth } from "@/components/layout/RequireAuth";
import { LoginPage } from "@/pages/LoginPage";
import { ReportDashboard } from "@/pages/ReportDashboard";
import { StoresPage } from "@/pages/Stores";

/**
 * Retries are limited to one: these queries are aggregates over a date range, so a failure is
 * usually a bad range or a service that is down, neither of which a second attempt fixes
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        const status = (error as { status?: number | null } | null)?.status;
        if (status === 401 || status === 403) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: "/",
        element: <AppShell />,
        children: [
          { index: true, element: <ReportDashboard /> },
          {
            path: "performance",
            lazy: async () => ({ Component: (await import("@/pages/Performance")).PerformancePage }),
          },
          ...(import.meta.env.VITE_WB_MAC_SHOP_INSIGHTS === "1" ? [{
            path: "shop-insights/:shop?",
            lazy: async () => ({ Component: (await import("@/pages/ShopInsights")).ShopInsightsPage }),
          }] : []),
          { path: "data-health", lazy: async () => ({ Component: (await import("@/pages/DataHealth")).DataHealthPage }) },
          { path: "organic-content", lazy: async () => ({ Component: (await import("@/pages/OrganicContent")).OrganicContentPage }) },
          { path: "billing", lazy: async () => ({ Component: (await import("@/pages/Billing")).BillingPage }) },
          { path: "meta", lazy: async () => ({ Component: (await import("@/pages/Meta")).MetaPage }) },
          { path: "customers", lazy: async () => ({ Component: (await import("@/pages/Customers")).CustomersPage }) },
          // The builder is switched off
          { path: "analysis", element: <Navigate to="/" replace /> },
          { path: "stores", element: <StoresPage /> },
          {
            path: "automation",
            lazy: async () => ({ Component: (await import("@/pages/Automation")).AutomationPage }),
          },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
