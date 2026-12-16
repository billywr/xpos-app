import type { ComponentType } from "react";
import { toSentenceCase } from "@/utils/textCase";
import { CountBadge } from "./CountBadge";

/**
 * Single tab configuration for AdminTabList.
 * enabled and disabledReason drive disabled state and tooltip.
 * icon: Lucide icon component (e.g. Building2, Package).
 */
export interface AdminTabItem {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  enabled: boolean;
  disabledReason?: string;
  badge?: number | string;
}

export interface AdminTabListProps {
  /** Unique id for the tablist (e.g. "org-setup") for aria and tab ids */
  tabListId: string;
  /** Aria label for the tablist */
  ariaLabel: string;
  tabs: AdminTabItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
}

/**
 * Horizontal tab bar for admin section pages. Uses padding so the first tab's
 * left border and focus ring are not clipped. Supports disabled tabs with tooltip.
 */
export function AdminTabList({
  tabListId,
  ariaLabel,
  tabs,
  activeTab,
  onTabChange,
}: AdminTabListProps) {
  return (
    <div
      className="border-b border-slate-200 pl-2 dark:border-slate-700"
      role="tablist"
      aria-label={ariaLabel}
    >
      <nav className="-mb-px flex flex-wrap gap-1" aria-label="Tabs">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          const bracketMatch = tab.label.match(/^(.*?)\s*\((\d+)\)$/);
          const displayLabel = bracketMatch ? bracketMatch[1] : tab.label;
          const badgeCount =
            tab.badge !== undefined
              ? tab.badge
              : bracketMatch
                ? Number(bracketMatch[2])
                : undefined;

          return (
            <button
              key={tab.id}
              id={`${tabListId}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-disabled={!tab.enabled}
              disabled={!tab.enabled}
              title={tab.disabledReason ?? undefined}
              onClick={() => tab.enabled && onTabChange(tab.id)}
              className={`inline-flex items-center gap-2 rounded-t-lg border px-4 py-3 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900 ${
                isActive
                  ? "border-primary-300 border-b-white bg-primary-50 text-primary-800 dark:border-primary-500/40 dark:border-b-slate-800 dark:bg-primary-950/40 dark:text-primary-300"
                  : tab.enabled
                    ? "border-transparent text-slate-600 hover:border-slate-300 hover:text-primary-600 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-primary-300"
                    : "cursor-not-allowed border-transparent text-slate-400 dark:text-slate-500"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  tab.enabled
                    ? "text-primary-600 dark:text-primary-400"
                    : "text-slate-400 dark:text-slate-500"
                }`}
                aria-hidden
              />
              <span>{toSentenceCase(displayLabel)}</span>
              {badgeCount !== undefined && badgeCount !== 0 && (
                <CountBadge
                  count={badgeCount}
                  variant="primary"
                  active={isActive}
                  size="sm"
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export interface AdminTabPanelProps {
  children: React.ReactNode;
  /** Unique id for this panel (e.g. "org-setup-panel") */
  panelId: string;
  /** Id of the tab that controls this panel (for aria-labelledby) */
  tabId: string;
}

/**
 * Wrapper for tab panel content. Rounded bottom border and padding to match AdminTabList.
 */
export function AdminTabPanel({ children, panelId, tabId }: AdminTabPanelProps) {
  return (
    <div
      className="rounded-b-lg border border-t-0 border-slate-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-800"
      role="tabpanel"
      id={panelId}
      aria-labelledby={tabId}
    >
      {children}
    </div>
  );
}
