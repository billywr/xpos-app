import type { QueryClient } from "@tanstack/react-query";
import { fetchOrgs } from "@/api/orgs";
import { fetchBranches } from "@/api/branches";
import { fetchCategories } from "@/api/categories";
import { fetchItems } from "@/api/items";
import { fetchInventoryReport } from "@/api/inventoryReport";
import { fetchRevenueDashboard } from "@/api/revenueDashboard";
import { fetchOperatorAnalyticsSnapshot } from "@/api/operatorAnalytics";

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getLast30DaysRange(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(now);
  start.setDate(start.getDate() - 29);
  return { start: formatLocalDate(start), end: formatLocalDate(now) };
}

/**
 * Prefetches core route data on hover/focus or startup so navigating between
 * menus renders cached data immediately instead of waiting for a cold fetch.
 * All errors are silently ignored (prefetch is best-effort).
 */
export function prefetchRouteData(
  queryClient: QueryClient,
  path: string,
  token: string | null,
  orgId: string | null,
  branchId: string | null
): void {
  if (!token) return;

  if (path === "/admin") {
    void queryClient.prefetchQuery({
      queryKey: ["orgs"],
      queryFn: () => fetchOrgs(token, { size: 200 }),
    });
    if (orgId) {
      void queryClient.prefetchQuery({
        queryKey: ["admin-dashboard-items", orgId],
        queryFn: () => fetchItems(token, orgId, { size: 200 }),
        staleTime: 5 * 60 * 1000,
      });
      if (branchId) {
        const { start, end } = getLast30DaysRange();
        void queryClient.prefetchQuery({
          queryKey: ["admin-revenue-dashboard", orgId, branchId, start, end],
          queryFn: () => fetchRevenueDashboard(token, orgId, branchId, start, end),
        });
        void queryClient.prefetchQuery({
          queryKey: ["admin-inventory-report", orgId, branchId],
          queryFn: () => fetchInventoryReport(token, orgId, branchId, { size: 100 }),
        });
        void queryClient.prefetchQuery({
          queryKey: ["admin-dashboard-snapshot", orgId, branchId, start, end],
          queryFn: () => fetchOperatorAnalyticsSnapshot(token, orgId, branchId, start, end),
        });
      }
    }
    return;
  }

  if (!orgId) return;

  if (path === "/admin/items" || path === "/admin/catalog" || path === "/operator/menu-order" || path === "/admin/pos" || path === "/admin/menu-order") {
    void queryClient.prefetchQuery({
      queryKey: ["categories", orgId],
      queryFn: () => fetchCategories(token, orgId, { size: 500 }),
      staleTime: 5 * 60 * 1000,
    });
    void queryClient.prefetchQuery({
      queryKey: ["items", orgId],
      queryFn: () => fetchItems(token, orgId, { size: 200 }),
      staleTime: 5 * 60 * 1000,
    });
    return;
  }

  if (path === "/admin/branches") {
    void queryClient.prefetchQuery({
      queryKey: ["branches", orgId],
      queryFn: () => fetchBranches(token, orgId, { size: 100 }),
    });
    return;
  }

  if (path === "/admin/analytics" && branchId) {
    const today = formatLocalDate(new Date());
    void queryClient.prefetchQuery({
      queryKey: ["operator-analytics-snapshot", orgId, branchId, today, today],
      queryFn: () => fetchOperatorAnalyticsSnapshot(token, orgId, branchId, today, today),
    });
  }
}
