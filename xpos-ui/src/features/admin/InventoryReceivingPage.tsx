import { useMemo } from "react";
import { useAdminContextSelection } from "@/hooks/useAdminContextSelection";
import { AdminTabList, AdminTabPanel } from "@/components/ui/AdminTabs";
import { SuppliersListPage } from "@/features/admin/SuppliersListPage";
import { GoodsReceiptPage } from "@/features/admin/GoodsReceiptPage";
import { StandardStockCountAdminPage } from "@/features/admin/StandardStockCountAdminPage";
import { InventoryPage } from "@/features/admin/InventoryPage";
import { Truck, PackagePlus, FileSpreadsheet, Package } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { usePersistedTab } from "@/hooks/usePersistedTab";

const TAB_LIST_ID = "inventory-receiving";

const TABS = [
  { id: "suppliers", label: "Suppliers", icon: Truck },
  { id: "stock", label: "Add stock", icon: PackagePlus },
  { id: "stock-taking", label: "Take stock", icon: FileSpreadsheet },
  { id: "inventory", label: "Inventory", icon: Package },
] as const;

type TabId = (typeof TABS)[number]["id"];

const VALID_TABS: readonly TabId[] = [
  "suppliers",
  "stock",
  "stock-taking",
  "inventory",
] as const;

export function InventoryReceivingPage() {
  const [activeTab, handleTabChange] = usePersistedTab<TabId>({
    tabListId: TAB_LIST_ID,
    validTabs: VALID_TABS,
    defaultTab: "stock",
    normalizeTab: (raw) => {
      if (raw === "goods-receipt") return "stock";
      if (raw === "standard-stock-count" || raw === "take-stock") return "stock-taking";
      return raw;
    },
  });

  const {
    selectedOrgId: contextOrgId,
    setSelectedOrgId: setContextOrgId,
    selectedBranchId: contextBranchId,
    setSelectedBranchId: setContextBranchId,
    orgs,
    branches,
    orgSelectOptions,
    branchSelectOptions,
  } = useAdminContextSelection();

  const hasOrgs = orgs.length > 0;

  const tabItems = useMemo(
    () =>
      TABS.map((tab) => ({
        id: tab.id,
        label: tab.label,
        icon: tab.icon,
        enabled: hasOrgs,
        disabledReason: hasOrgs ? undefined : "Add at least one organization first.",
      })),
    [hasOrgs]
  );

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            Stock & inventory
          </h1>
        </div>
        {hasOrgs && (orgs.length > 1 || branches.length > 1) && (
          <div className="flex flex-wrap items-center gap-4">
            {orgs.length > 1 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="inv-rec-context-org"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Organization
                </label>
                <SearchableSelect
                  id="inv-rec-context-org"
                  options={orgSelectOptions}
                  value={contextOrgId}
                  onChange={setContextOrgId}
                  placeholder="Search organization…"
                  compact
                  className="min-w-[11rem]"
                  controlClassName="shadow-sm focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500"
                />
              </div>
            )}
            {branches.length > 1 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="inv-rec-context-branch"
                  className="text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Branch
                </label>
                <SearchableSelect
                  id="inv-rec-context-branch"
                  options={branchSelectOptions}
                  value={contextBranchId}
                  onChange={setContextBranchId}
                  disabled={!contextOrgId}
                  placeholder="Search branch…"
                  compact
                  className="min-w-[11rem]"
                  controlClassName="shadow-sm focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500 disabled:opacity-60"
                />
              </div>
            )}
          </div>
        )}
      </div>

      <AdminTabList
        tabListId={TAB_LIST_ID}
        ariaLabel="Inventory sections"
        tabs={tabItems}
        activeTab={activeTab}
        onTabChange={(id) => handleTabChange(id as TabId)}
      />

      <AdminTabPanel
        panelId={`${TAB_LIST_ID}-panel-${activeTab}`}
        tabId={`${TAB_LIST_ID}-tab-${activeTab}`}
      >
        {activeTab === "suppliers" && (
          <SuppliersListPage
            initialOrgId={contextOrgId || undefined}
            onOrgChange={setContextOrgId}
          />
        )}
        {activeTab === "stock" && (
          <GoodsReceiptPage
            initialOrgId={contextOrgId || undefined}
            initialBranchId={contextBranchId || undefined}
          />
        )}
        {activeTab === "stock-taking" && (
          <StandardStockCountAdminPage
            initialOrgId={contextOrgId || undefined}
            initialBranchId={contextBranchId || undefined}
            embedded
          />
        )}
        {activeTab === "inventory" && (
          <InventoryPage
            initialOrgId={contextOrgId || undefined}
            initialBranchId={contextBranchId || undefined}
          />
        )}
      </AdminTabPanel>
    </div>
  );
}
