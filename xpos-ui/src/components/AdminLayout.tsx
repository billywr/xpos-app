import { useState, useMemo, useEffect, useCallback } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { PageTransition } from "@/components/ui/PageTransition";
import { ChevronDown, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useAppSelector } from "@/hooks/useAppSelector";
import { selectToken } from "@/store/selectors/authSelectors";
import { selectOrgId, selectBranchId } from "@/store/selectors/orgContextSelectors";
import { prefetchRouteData } from "@/utils/prefetchRouteData";
import { useSidebarCollapsed } from "@/hooks/useSidebarCollapsed";
import { useNavVisibilityContext } from "@/contexts/NavVisibilityContext";
import { isNavItemVisible } from "@/hooks/useAdminNavVisibility";
import { ADMIN_NAV_ITEMS, ADMIN_GROUP_ORDER } from "@/config/adminNavItems";
import { AssistantWidget } from "@/components/AssistantWidget";
import { toSentenceCase } from "@/utils/textCase";

function groupNavItems(items: typeof ADMIN_NAV_ITEMS) {
  const byGroup = new Map<string, typeof ADMIN_NAV_ITEMS>();
  for (const item of items) {
    const group = item.group ?? "Other";
    const list = byGroup.get(group) ?? [];
    list.push(item);
    byGroup.set(group, list);
  }
  return ADMIN_GROUP_ORDER.filter((g) => byGroup.has(g)).map((group) => ({
    label: group,
    items: byGroup.get(group) ?? [],
  }));
}

export function AdminLayout() {
  const [collapsed, toggle] = useSidebarCollapsed();
  const { adminVisibility: visibilityState, getAdminLabel, isReady } = useNavVisibilityContext();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const queryClient = useQueryClient();
  const token = useAppSelector(selectToken);
  const orgId = useAppSelector(selectOrgId);
  const branchId = useAppSelector(selectBranchId);

  const handlePrefetch = useCallback(
    (path: string) => {
      prefetchRouteData(queryClient, path, token, orgId, branchId);
    },
    [queryClient, token, orgId, branchId]
  );

  const visibleNavItems = useMemo(
    () =>
      ADMIN_NAV_ITEMS.filter((item) =>
        isNavItemVisible(item.to, item.canHide, visibilityState)
      ),
    [visibilityState]
  );

  const navGroups = useMemo(() => groupNavItems(visibleNavItems), [visibleNavItems]);

  const activeGroupLabels = useMemo(() => {
    const path = location.pathname;
    const set = new Set<string>();
    for (const g of navGroups) {
      const hasActive = g.items.some((item) => {
        if (item.end) return path === item.to;
        return path === item.to || path.startsWith(item.to + "/");
      });
      if (hasActive) set.add(g.label);
    }
    return set;
  }, [location.pathname, navGroups]);

  const [openGroups, setOpenGroups] = useState<Set<string>>(
    () => new Set(ADMIN_GROUP_ORDER)
  );

  useEffect(() => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      for (const label of activeGroupLabels) next.add(label);
      return next;
    });
  }, [activeGroupLabels]);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  const HEADER_HEIGHT = "3.5rem";

  const sidebarNav = (isMobile: boolean) => {
    const showLabels = isMobile || !collapsed;
    if (!isReady) {
      return (
        <nav className="flex-1 space-y-2 overflow-y-auto p-2" aria-label="Admin" aria-busy="true">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${
                !showLabels ? "justify-center" : ""
              }`}
              aria-hidden="true"
            >
              <div className="h-5 w-5 shrink-0 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
              {showLabels && (
                <div className="h-4 flex-1 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
              )}
            </div>
          ))}
        </nav>
      );
    }
    return (
    <nav
      className="flex-1 divide-y-2 divide-slate-200 overflow-y-auto p-2 dark:divide-white/15"
      aria-label="Admin"
    >
      {navGroups.map(({ label: groupLabel, items: groupItems }) => {
        const isOpen = openGroups.has(groupLabel);
        const singleItem = groupItems.length === 1;
        return (
          <div key={groupLabel} className="space-y-1 py-1.5 first:pt-0 last:pb-0">
            {showLabels && !singleItem ? (
              <button
                type="button"
                onClick={() => toggleGroup(groupLabel)}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-300"
                aria-expanded={isOpen}
              >
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                )}
                {toSentenceCase(groupLabel)}
              </button>
            ) : null}
            {(singleItem || !showLabels || isOpen) && (
              <div className="divide-y-2 divide-slate-200 dark:divide-white/15">
                {groupItems.map(({ to, label, icon: Icon, end }) => {
                  const displayLabel = toSentenceCase(getAdminLabel(to, label));
                  return (
                  <div key={to} className="py-1 first:pt-0 last:pb-0">
                    <NavLink
                      to={to}
                      end={end}
                      title={displayLabel}
                      onMouseEnter={() => handlePrefetch(to)}
                      onFocus={() => handlePrefetch(to)}
                      onClick={isMobile ? closeMobile : undefined}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg py-2.5 text-sm font-medium transition ${
                          !showLabels ? "justify-center px-3" : singleItem ? "px-3" : "pl-6 pr-3"
                        } ${
                          isActive
                            ? "bg-primary-600 text-white dark:bg-primary-500"
                            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-white dark:hover:bg-white/10 dark:hover:text-white"
                        }`
                      }
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      {showLabels && <span>{displayLabel}</span>}
                    </NavLink>
                  </div>
                );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
    );
  };

  return (
    <div className="flex min-h-0 flex-1">
      {/* Mobile hamburger button */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="fixed bottom-4 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg md:hidden"
        aria-label="Open sidebar menu"
      >
        <Menu className="h-6 w-6" />
      </button>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={closeMobile}
            aria-hidden="true"
          />
          <aside
            className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-darkNav"
            style={{ top: 0 }}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-3 py-3 dark:border-white/10">
              <h2 className="font-semibold text-slate-800 dark:text-white">Admin</h2>
              <button
                type="button"
                onClick={closeMobile}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-white dark:hover:bg-white/10 dark:hover:text-white"
                aria-label="Close sidebar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarNav(true)}
          </aside>
        </div>
      )}

      {/* Desktop sidebar: fixed so it always extends to bottom regardless of page length */}
      <aside
        className={`fixed left-0 z-10 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-200 md:flex dark:border-white/10 dark:bg-darkNav ${
          collapsed ? "w-[4.25rem]" : "w-56"
        }`}
        style={{
          top: HEADER_HEIGHT,
          bottom: 0,
        }}
      >
        <div
          className={`flex items-center border-b border-slate-200 px-3 py-3 dark:border-white/10 ${
            collapsed ? "justify-end" : "justify-between"
          }`}
        >
          {!collapsed && (
            <h2 className="font-semibold text-slate-800 dark:text-white">Admin</h2>
          )}
          <button
            type="button"
            onClick={toggle}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-white dark:hover:bg-white/10 dark:hover:text-white"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-5 w-5" />
            ) : (
              <PanelLeftClose className="h-5 w-5" />
            )}
          </button>
        </div>
        {sidebarNav(false)}
      </aside>

      {/* Content area: offset by sidebar width on desktop, full-width on mobile */}
      <main
        className={`min-h-screen xl:min-h-[calc(100vh-3.5rem)] min-w-0 flex-1 overflow-auto bg-transparent p-1.5 sm:p-4 xl:p-6 transition-[margin] duration-200 ${
          collapsed ? "md:ml-[4.25rem]" : "md:ml-56"
        }`}
      >
        <PageTransition />
      </main>
      <AssistantWidget />
    </div>
  );
}
