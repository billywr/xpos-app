import { useState, useEffect, useRef, useMemo } from "react";
import { FORM_LIST } from "@/config/formCustomizationRegistry";
import { TABLE_LIST } from "@/config/tableCustomizationRegistry";
import { useQuery } from "@tanstack/react-query";
import { useNavVisibilityContext } from "@/contexts/NavVisibilityContext";
import { useAppSelector } from "@/hooks/useAppSelector";
import { usePersistedTab } from "@/hooks/usePersistedTab";
import { selectToken } from "@/store/selectors/authSelectors";
import { selectOrgId, selectOrgName } from "@/store/selectors/orgContextSelectors";
import { fetchAssistantSettings, fetchAssistantUsage } from "@/api/assistant";
import { isNavItemVisible } from "@/hooks/useAdminNavVisibility";
import { isOperatorNavItemVisible } from "@/hooks/useOperatorNavVisibility";
import { isHeaderNavItemVisible } from "@/hooks/useHeaderNavVisibility";
import { ADMIN_NAV_ITEMS, ADMIN_GROUP_ORDER } from "@/config/adminNavItems";
import { OPERATOR_NAV_ITEMS, OPERATOR_GROUP_ORDER } from "@/config/operatorNavItems";
import { HEADER_NAV_ITEMS } from "@/config/headerNavItems";
import {
  MENU_ORDER_SHOW_ORDER_TYPE,
  MENU_ORDER_SHOW_TABLE_SELECT,
  MENU_ORDER_SHOW_ITEM_LIST,
  MENU_ORDER_SHOW_HIDE_OOS,
  isMenuOrderOptionVisible,
} from "@/config/menuOrderVisibility";
import {
  BARCODE_GOODS_RECEIPT,
  BARCODE_ITEMS,
  BARCODE_MENU_ORDER,
  isBarcodeVisible,
} from "@/config/barcodeVisibility";
import {
  STOCK_RECEIPT_MAX_QTY_KEY,
  STOCK_RECEIPT_DIGITS_ONLY_KEY,
  STOCK_RECEIPT_SHOW_LIMIT_KEY,
  STOCK_RECEIPT_QTY_PRESETS,
  getStockReceiptMaxQty,
  isStockReceiptDigitsOnly,
  isStockReceiptShowLimit,
} from "@/config/goodsReceiptSettings";
import {
  STD_STOCK_COUNT_SHOW_PDF,
  STD_STOCK_COUNT_SHOW_SAVE,
  STD_STOCK_COUNT_SHOW_RECONCILE,
  STD_STOCK_COUNT_SHOW_RECORD_SALES,
  isStdStockCountButtonVisible,
} from "@/config/stdStockCountVisibility";
import {
  ASSISTANT_SHOW_WIDGET,
  isAssistantWidgetVisible,
} from "@/config/assistantVisibility";
import {
  isToastTimeVisible,
  setToastTimeVisible,
} from "@/config/toastSettings";
import {
  isPosExpandedByDefault,
  setPosExpandedByDefault,
  getPosLayout,
  setPosLayout,
  isPosVerticalCategoryCardVisible,
  setPosVerticalCategoryCardVisible,
  isPosSelectedCategoryLabelVisible,
  setPosSelectedCategoryLabelVisible,
  isPosDummyImageBgForUploaded,
  setPosDummyImageBgForUploaded,
  isPosDummyImageBgShowBadge,
  setPosDummyImageBgShowBadge,
  type PosLayoutOption,
} from "@/config/posAppearanceSettings";
import { ItemDummyBackground } from "@/components/ItemDummyBackground";
import {
  Settings,
  Upload,
  Trash2,
  Store,
  SlidersHorizontal,
  LayoutDashboard,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Palette,
  Search,
  X,
  FileText,
  ShieldCheck,
  Table2,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { AdminTabList, type AdminTabItem } from "@/components/ui/AdminTabs";
import { MpesaSettingsSection } from "@/features/admin/MpesaSettingsSection";
import { AuditSettingsSection } from "@/features/admin/AuditSettingsSection";
import { FormCustomizationSettingsSection } from "@/features/admin/FormCustomizationSettingsSection";
import { TableCustomizationSettingsSection } from "@/features/admin/TableCustomizationSettingsSection";
import { resizeImageForLogo } from "@/utils/logoResize";

export type SettingsTabId =
  | "top-bar"
  | "admin-sidebar"
  | "operator-sidebar"
  | "pos"
  | "forms"
  | "tables"
  | "mpesa"
  | "audit"
  | "assistant"
  | "appearance";

export const SETTINGS_TABS: AdminTabItem[] = [
  { id: "top-bar", label: "Top bar", icon: SlidersHorizontal, enabled: true },
  { id: "admin-sidebar", label: "Admin sidebar", icon: LayoutDashboard, enabled: true },
  { id: "operator-sidebar", label: "Operator sidebar", icon: Store, enabled: true },
  { id: "pos", label: "POS & features", icon: ShoppingBag, enabled: true },
  { id: "forms", label: "Forms & sheets", icon: FileText, enabled: true },
  { id: "tables", label: "Tables & lists", icon: Table2, enabled: true },
  { id: "mpesa", label: "M-Pesa", icon: Smartphone, enabled: true },
  { id: "audit", label: "Audit trail", icon: ShieldCheck, enabled: true },
  { id: "assistant", label: "AI assistant", icon: Sparkles, enabled: true },
  { id: "appearance", label: "Appearance", icon: Palette, enabled: true },
];

const VALID_SETTINGS_TAB_IDS: readonly SettingsTabId[] = SETTINGS_TABS.map(
  (t) => t.id as SettingsTabId
);

const DARK_THEMES = [
  { id: "petrol", name: "Petrol", colors: ["#011f2a", "#022633", "#063142", "#06b6d4"] },
  { id: "cyber-teal", name: "Nordic Teal", colors: ["#061a24", "#0a2533", "#103548", "#14b8a6"] },
  { id: "emerald", name: "Emerald", colors: ["#022015", "#042c1e", "#073d2b", "#10b981"] },
  { id: "moss", name: "Pine Moss", colors: ["#0e1f14", "#14291c", "#1c3a28", "#22c55e"] },
  { id: "jade", name: "Jade Mint", colors: ["#061e1b", "#0b2925", "#123c37", "#2dd4bf"] },
  { id: "obsidian", name: "Obsidian OLED", colors: ["#050505", "#0c0c0e", "#151518", "#38bdf8"] },
  { id: "charcoal", name: "Charcoal", colors: ["#121316", "#181a1f", "#23262e", "#6366f1"] },
  { id: "navy", name: "Executive Navy", colors: ["#070e1b", "#0c172a", "#152542", "#3b82f6"] },
  { id: "amber", name: "Amber Espresso", colors: ["#15100c", "#1d1712", "#2a211a", "#f59e0b"] },
  { id: "ocean", name: "Ocean", colors: ["#0d2a4a", "#113264", "#164278", "#0ea5e9"] },
  { id: "slate", name: "Slate", colors: ["#111318", "#1a1d24", "#24282f", "#94a3b8"] },
  { id: "forest", name: "Magenta", colors: ["#3a1243", "#52124d", "#601558", "#ec4899"] },
  { id: "ember", name: "Midnight", colors: ["#0d0d24", "#141432", "#1c1c3d", "#8b5cf6"] },
] as const;

interface SettingsSection {
  id: string;
  tabId: SettingsTabId;
  tabLabel: string;
  title: string;
  description: string;
  keywords: string[];
  render: () => React.ReactNode;
}

function groupAdminNavItems() {
  const byGroup = new Map<string, typeof ADMIN_NAV_ITEMS>();
  for (const item of ADMIN_NAV_ITEMS) {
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

function groupOperatorNavItems() {
  const byGroup = new Map<string, typeof OPERATOR_NAV_ITEMS>();
  for (const item of OPERATOR_NAV_ITEMS) {
    const group = item.group ?? "Other";
    const list = byGroup.get(group) ?? [];
    list.push(item);
    byGroup.set(group, list);
  }
  return OPERATOR_GROUP_ORDER.filter((g) => byGroup.has(g)).map((group) => ({
    label: group,
    items: byGroup.get(group) ?? [],
  }));
}

const adminNavGroups = groupAdminNavItems();
const operatorNavGroups = groupOperatorNavItems();

function LogoUploadRow({
  logoDataUrl,
  onLogoChange,
  onLogoRemove,
  isSaving,
}: {
  logoDataUrl: string | null;
  onLogoChange: (dataUrl: string) => void;
  onLogoRemove: () => void;
  isSaving: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please select an image (PNG, JPEG, etc.)");
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await resizeImageForLogo(file);
      onLogoChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process image");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-[11rem] flex-1">
        <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
          System logo
        </label>
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-600 dark:bg-slate-700">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt="Logo"
                className="h-full w-full object-contain"
              />
            ) : (
              <Store className="h-6 w-6 text-slate-400 dark:text-slate-500" />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Upload logo"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSaving || uploading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Upload className="h-4 w-4" />
              {logoDataUrl ? "Change" : "Upload"}
            </button>
            {logoDataUrl && (
              <button
                type="button"
                onClick={onLogoRemove}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:bg-slate-800 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>
            )}
          </div>
        </div>
        {error && (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
        )}
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          PNG, JPEG or WebP. Shown in header and operator bar. Max 160px.
        </p>
      </div>
    </div>
  );
}

function NavItemRow({
  path,
  defaultLabel,
  customLabel,
  visible,
  canHide,
  onToggle,
  onLabelChange,
  rowLabel,
}: {
  path: string;
  defaultLabel: string;
  customLabel: string;
  visible: boolean;
  canHide: boolean;
  onToggle: (visible: boolean) => void;
  onLabelChange: (path: string, label: string) => void;
  rowLabel?: string;
}) {
  const [localValue, setLocalValue] = useState(customLabel || "");
  const isEditingRef = useRef(false);
  const latestValueRef = useRef(localValue);
  latestValueRef.current = localValue;
  const latestSavedRef = useRef(customLabel);
  latestSavedRef.current = customLabel;
  const onLabelChangeRef = useRef(onLabelChange);
  onLabelChangeRef.current = onLabelChange;

  useEffect(() => {
    if (!isEditingRef.current) {
      setLocalValue(customLabel || "");
    }
  }, [customLabel]);

  // Flush pending edit if the row unmounts while focused (e.g. during settings search)
  useEffect(() => {
    return () => {
      if (isEditingRef.current) {
        const trimmed = latestValueRef.current.trim();
        if (trimmed !== latestSavedRef.current.trim()) {
          onLabelChangeRef.current(path, trimmed);
        }
      }
    };
  }, [path]);

  const handleBlur = () => {
    isEditingRef.current = false;
    const trimmed = localValue.trim();
    const savedTrimmed = customLabel.trim();
    if (trimmed !== savedTrimmed) {
      onLabelChange(path, trimmed);
    }
  };

  const displayLabel = (customLabel || localValue).trim() || defaultLabel;
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-[11rem] flex-1">
        {rowLabel && (
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
            {rowLabel}
          </label>
        )}
        <input
          type="text"
          value={localValue}
          onChange={(e) => {
            isEditingRef.current = true;
            setLocalValue(e.target.value);
          }}
          onFocus={() => {
            isEditingRef.current = true;
          }}
          onBlur={handleBlur}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder={defaultLabel}
          className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:placeholder-slate-500"
          aria-label={`Label for ${displayLabel}`}
        />
        {(customLabel || localValue).trim() && (
          <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
            Default: {defaultLabel}
          </span>
        )}
      </div>
      {canHide ? (
        <label className="relative flex shrink-0 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={visible}
            onChange={(e) => onToggle(e.target.checked)}
            className="peer sr-only"
          />
          <div className="h-6 w-11 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-primary-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 dark:bg-slate-600 dark:after:border-slate-500 dark:peer-focus:ring-primary-800" />
          <span className="text-sm text-slate-600 dark:text-slate-400">
            {visible ? "Visible" : "Hidden"}
          </span>
        </label>
      ) : (
        <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
          Always visible
        </span>
      )}
    </div>
  );
}

function MenuOrderVisibilityRow({
  label,
  visible,
  onToggle,
  activeLabel = "Visible",
  inactiveLabel = "Hidden",
}: {
  label: string;
  visible: boolean;
  onToggle: (visible: boolean) => void;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
      <label className="relative flex shrink-0 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          aria-label={label}
          checked={visible}
          onChange={(e) => onToggle(e.target.checked)}
          className="peer sr-only"
        />
        <div className="h-6 w-11 rounded-full bg-slate-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-slate-300 after:bg-white after:transition-all after:content-[''] peer-checked:bg-primary-600 peer-checked:after:translate-x-full peer-checked:after:border-white peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-primary-300 dark:bg-slate-600 dark:after:border-slate-500 dark:peer-focus:ring-primary-800" />
        <span className="text-sm text-slate-600 dark:text-slate-400">
          {visible ? activeLabel : inactiveLabel}
        </span>
      </label>
    </div>
  );
}

function AssistantUsageSection() {
  const token = useAppSelector(selectToken);
  const orgId = useAppSelector(selectOrgId);

  const usageQuery = useQuery({
    queryKey: ["assistant-usage", token, orgId],
    queryFn: () => fetchAssistantUsage(token, orgId!, 7),
    enabled: Boolean(token && orgId),
  });

  const settingsQuery = useQuery({
    queryKey: ["assistant-settings", token, orgId],
    queryFn: () => fetchAssistantSettings(token, orgId!),
    enabled: Boolean(token && orgId),
  });

  if (!orgId) {
    return (
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
          AI usage & governance
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Select an organization context to view assistant usage metrics.
        </p>
      </section>
    );
  }

  const usage = usageQuery.data;
  const settings = settingsQuery.data;

  return (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        AI usage & governance
      </h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Branch-scoped assistant queries are logged with tool name, latency, and optional LLM routing.
        LLM model and token budget are configured on the server.
      </p>
      <div className="min-w-0 max-w-xl rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        {usageQuery.isLoading && (
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading usage…</p>
        )}
        {usageQuery.isError && (
          <p className="text-sm text-red-700 dark:text-red-300">Could not load usage data.</p>
        )}
        {usage && (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Queries (7 days)</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">
                {usage.totalQueries}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">LLM tokens (7 days)</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">
                {usage.llmTokensUsed}
              </dd>
            </div>
            {settings && (
              <>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">LLM routing</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white">
                    {settings.llmConfigured && settings.llmEnabled ? settings.model : "Disabled"}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Daily token cap / org</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white">
                    {settings.maxTokensPerDayPerOrg > 0
                      ? settings.maxTokensPerDayPerOrg.toLocaleString()
                      : "Unlimited"}
                  </dd>
                </div>
              </>
            )}
          </dl>
        )}
        {usage?.topIntents && usage.topIntents.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-600">
            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              Top intents
            </p>
            <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300">
              {usage.topIntents.slice(0, 5).map((row) => (
                <li key={row.intent} className="flex justify-between gap-2">
                  <span>{row.intent}</span>
                  <span className="font-medium">{row.count}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

export function AdminSettingsPage() {
  const [activeTab, handleTabChange] = usePersistedTab<SettingsTabId>({
    tabListId: "settings-tabs",
    validTabs: VALID_SETTINGS_TAB_IDS,
    defaultTab: "top-bar",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const orgName = useAppSelector(selectOrgName);

  const handleTabSelect = (tabId: SettingsTabId) => {
    setSearchQuery("");
    handleTabChange(tabId);
  };

  const {
    adminVisibility: visibilityState,
    operatorVisibility: opVisibilityState,
    headerVisibility: headerVisibilityState,
    adminLabels,
    operatorLabels,
    headerLabels,
    setAdminVisible: setVisible,
    setOperatorVisible: opSetVisible,
    setHeaderVisible: setHeaderVisible,
    setAdminLabel,
    setOperatorLabel,
    setHeaderLabel,
    getHeaderLogo,
    setHeaderLogo,
    resetAdminToDefaults: resetToDefaults,
    resetOperatorToDefaults: opResetToDefaults,
    resetHeaderToDefaults: resetHeaderToDefaults,
    resetAdminLabels,
    resetOperatorLabels,
    resetHeaderLabels,
    darkTheme,
    setDarkTheme,
    needsOrgSelection,
    isSaving,
  } = useNavVisibilityContext();

  const renderTopNav = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        Top navigation bar
      </h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        System logo and app name (shown in header, operator bar). Home, Admin,
        Operator, Org links. Database values (org dropdown, user name) are
        shown as-is.
      </p>
      <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <div className="space-y-3">
          <LogoUploadRow
            logoDataUrl={getHeaderLogo()}
            onLogoChange={(url) => setHeaderLogo(url)}
            onLogoRemove={() => setHeaderLogo(null)}
            isSaving={isSaving}
          />
          {HEADER_NAV_ITEMS.map((item) => (
            <NavItemRow
              key={item.path}
              path={item.path}
              defaultLabel={item.label}
              customLabel={headerLabels[item.path] ?? ""}
              visible={isHeaderNavItemVisible(
                item.path,
                item.canHide,
                headerVisibilityState
              )}
              canHide={item.canHide}
              onToggle={(v) => setHeaderVisible(item.path, v)}
              onLabelChange={setHeaderLabel}
              rowLabel={item.rowLabel}
            />
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={resetHeaderToDefaults}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Reset visibility (show all)
        </button>
        <button
          type="button"
          onClick={resetHeaderLabels}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Reset labels to default
        </button>
      </div>
    </section>
  );

  const renderAdminSidebar = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        Admin sidebar
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {adminNavGroups.map(({ label: groupLabel, items: groupItems }) => (
          <div
            key={groupLabel}
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
          >
            <h3 className="mb-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
              {groupLabel}
            </h3>
            <div className="space-y-3">
              {groupItems.map((item) => (
                <NavItemRow
                  key={item.to}
                  path={item.to}
                  defaultLabel={item.label}
                  customLabel={adminLabels[item.to] ?? ""}
                  visible={isNavItemVisible(
                    item.to,
                    item.canHide,
                    visibilityState
                  )}
                  canHide={item.canHide}
                  onToggle={(v) => setVisible(item.to, v)}
                  onLabelChange={setAdminLabel}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={resetToDefaults}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Reset visibility (show all)
        </button>
        <button
          type="button"
          onClick={resetAdminLabels}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Reset labels to default
        </button>
      </div>
    </section>
  );

  const renderOperatorSidebar = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        Operator sidebar
      </h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {operatorNavGroups.map(({ label: groupLabel, items: groupItems }) => (
          <div
            key={groupLabel}
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800"
          >
            <h3 className="mb-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
              {groupLabel}
            </h3>
            <div className="space-y-3">
              {groupItems.map((item) => (
                <NavItemRow
                  key={item.to}
                  path={item.to}
                  defaultLabel={item.label}
                  customLabel={operatorLabels[item.to] ?? ""}
                  visible={isOperatorNavItemVisible(
                    item.to,
                    item.canHide,
                    opVisibilityState
                  )}
                  canHide={item.canHide}
                  onToggle={(v) => opSetVisible(item.to, v)}
                  onLabelChange={setOperatorLabel}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={opResetToDefaults}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Reset visibility (show all)
        </button>
        <button
          type="button"
          onClick={resetOperatorLabels}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Reset labels to default
        </button>
      </div>
    </section>
  );

  const renderPos = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        POS (operator)
      </h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Show or hide elements on the operator POS screen: order type
        (Dine-in / Takeaway / Delivery), table selector, the item list
        (categories and search), and the Hide OOS toggle.
      </p>
      <div className="min-w-0 max-w-xl rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <div className="space-y-4">
          <MenuOrderVisibilityRow
            label="Order type (Dine-in / Takeaway / Delivery)"
            visible={isMenuOrderOptionVisible(
              opVisibilityState,
              MENU_ORDER_SHOW_ORDER_TYPE
            )}
            onToggle={(v) => opSetVisible(MENU_ORDER_SHOW_ORDER_TYPE, v)}
          />
          <MenuOrderVisibilityRow
            label="Table selector"
            visible={isMenuOrderOptionVisible(
              opVisibilityState,
              MENU_ORDER_SHOW_TABLE_SELECT
            )}
            onToggle={(v) => opSetVisible(MENU_ORDER_SHOW_TABLE_SELECT, v)}
          />
          <MenuOrderVisibilityRow
            label="Item list (categories and search)"
            visible={isMenuOrderOptionVisible(
              opVisibilityState,
              MENU_ORDER_SHOW_ITEM_LIST
            )}
            onToggle={(v) => opSetVisible(MENU_ORDER_SHOW_ITEM_LIST, v)}
          />
          <MenuOrderVisibilityRow
            label="Hide OOS toggle (out-of-stock filter)"
            visible={isMenuOrderOptionVisible(
              opVisibilityState,
              MENU_ORDER_SHOW_HIDE_OOS
            )}
            onToggle={(v) => opSetVisible(MENU_ORDER_SHOW_HIDE_OOS, v)}
          />
        </div>
      </div>
      <div className="mt-4 max-w-xl rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-700/60 dark:bg-slate-800/50 flex items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            POS item image background & layout
          </span>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Configure POS fullscreen layout and dark glowing background for uploaded item images.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleTabSelect("appearance")}
          className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Appearance
        </button>
      </div>
    </section>
  );

  const renderStockCount = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        Standard stock count
      </h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Show or hide toolbar buttons on the operator standard stock taking page.
      </p>
      <div className="min-w-0 max-w-xl rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <div className="space-y-4">
          <MenuOrderVisibilityRow
            label="Download"
            visible={isStdStockCountButtonVisible(
              opVisibilityState,
              STD_STOCK_COUNT_SHOW_PDF
            )}
            onToggle={(v) => opSetVisible(STD_STOCK_COUNT_SHOW_PDF, v)}
          />
          <MenuOrderVisibilityRow
            label="Save"
            visible={isStdStockCountButtonVisible(
              opVisibilityState,
              STD_STOCK_COUNT_SHOW_SAVE
            )}
            onToggle={(v) => opSetVisible(STD_STOCK_COUNT_SHOW_SAVE, v)}
          />
          <MenuOrderVisibilityRow
            label="Reconcile inventory"
            visible={isStdStockCountButtonVisible(
              opVisibilityState,
              STD_STOCK_COUNT_SHOW_RECONCILE
            )}
            onToggle={(v) => opSetVisible(STD_STOCK_COUNT_SHOW_RECONCILE, v)}
          />
          <MenuOrderVisibilityRow
            label="Record sales"
            visible={isStdStockCountButtonVisible(
              opVisibilityState,
              STD_STOCK_COUNT_SHOW_RECORD_SALES
            )}
            onToggle={(v) => opSetVisible(STD_STOCK_COUNT_SHOW_RECORD_SALES, v)}
          />
        </div>
      </div>
    </section>
  );

  const renderBarcode = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        Barcode (per screen)
      </h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Show or hide barcode scan / barcode field on each screen. When
        hidden, the barcode input is not shown on that screen.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <h3 className="mb-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
            Admin
          </h3>
          <div className="space-y-4">
            <MenuOrderVisibilityRow
              label="Add stock: barcode scan"
              visible={isBarcodeVisible(
                visibilityState,
                BARCODE_GOODS_RECEIPT
              )}
              onToggle={(v) => setVisible(BARCODE_GOODS_RECEIPT, v)}
            />
            <MenuOrderVisibilityRow
              label="Catalog (Items): barcode field"
              visible={isBarcodeVisible(visibilityState, BARCODE_ITEMS)}
              onToggle={(v) => setVisible(BARCODE_ITEMS, v)}
            />
          </div>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
          <h3 className="mb-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
            Operator
          </h3>
          <div className="space-y-4">
            <MenuOrderVisibilityRow
              label="POS: barcode scan"
              visible={isBarcodeVisible(
                opVisibilityState,
                BARCODE_MENU_ORDER
              )}
              onToggle={(v) => opSetVisible(BARCODE_MENU_ORDER, v)}
            />
          </div>
        </div>
      </div>
    </section>
  );

  const renderStockReceiving = () => {
    const maxQty = getStockReceiptMaxQty(adminLabels);
    const digitsOnly = isStockReceiptDigitsOnly(adminLabels);
    const showLimit = isStockReceiptShowLimit(adminLabels);
    const configuredRaw = adminLabels[STOCK_RECEIPT_MAX_QTY_KEY];

    return (
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
          Stock receiving (Add stock)
        </h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Limit quantities when adding stock to prevent fat-finger entry errors. By default, quantity is limited to 2 digits (max 99). You can configure a higher maximum default quantity (e.g. 100, 200, 500) for your organization.
        </p>
        <div className="min-w-0 max-w-xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="stock-max-qty"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Maximum quantity per line
                </label>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                  Active limit: {maxQty}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Quantity in &ldquo;Add stock&rdquo; cannot exceed this number. Default is 99 (2 digits).
              </p>

              {/* Quick Presets */}
              <div className="mt-3 flex flex-wrap gap-2">
                {STOCK_RECEIPT_QTY_PRESETS.map((preset) => {
                  const isSelected =
                    configuredRaw === String(preset.value) ||
                    (!configuredRaw && preset.value === 99);
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() =>
                        setAdminLabel(
                          STOCK_RECEIPT_MAX_QTY_KEY,
                          preset.value === 99 ? "" : String(preset.value)
                        )
                      }
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? "border-primary-500 bg-primary-50 text-primary-700 ring-1 ring-primary-500 dark:border-primary-400 dark:bg-primary-950/50 dark:text-primary-300"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Custom input */}
              <div className="mt-3.5 flex items-center gap-3">
                <div className="relative w-40">
                  <input
                    id="stock-max-qty"
                    type="number"
                    min="1"
                    step="1"
                    value={configuredRaw ?? ""}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, "");
                      setAdminLabel(STOCK_RECEIPT_MAX_QTY_KEY, val);
                    }}
                    placeholder="99 (default)"
                    aria-label="Maximum stock receiving quantity"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums text-slate-900 shadow-sm focus:border-primary-500 focus:outline-none dark:border-slate-600 dark:bg-slate-700 dark:text-white"
                  />
                </div>
                {configuredRaw && (
                  <button
                    type="button"
                    onClick={() => setAdminLabel(STOCK_RECEIPT_MAX_QTY_KEY, "")}
                    className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Reset to default (99)
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 dark:border-slate-700">
              <MenuOrderVisibilityRow
                label="Show max limit badge in Add stock"
                visible={showLimit}
                onToggle={(v) =>
                  setAdminLabel(
                    STOCK_RECEIPT_SHOW_LIMIT_KEY,
                    v ? "true" : ""
                  )
                }
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Displays the &ldquo;max {maxQty}&rdquo; badge above the Qty field in the stock receiving form.
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4 dark:border-slate-700">
              <MenuOrderVisibilityRow
                label="Limit to whole digits only"
                visible={digitsOnly}
                activeLabel="Enabled"
                inactiveLabel="Disabled"
                onToggle={(v) =>
                  setAdminLabel(
                    STOCK_RECEIPT_DIGITS_ONLY_KEY,
                    v ? "" : "false"
                  )
                }
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Restricts quantity to integers (0-9) and prevents typing decimal points, negative signs, or non-numeric characters.
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  };

  const renderForms = () => <FormCustomizationSettingsSection />;

  const renderTables = () => <TableCustomizationSettingsSection />;

  const renderMpesa = () => <MpesaSettingsSection />;

  const renderAssistant = () => (
    <section>
      <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
        XPOS Assistant
      </h2>
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Show or hide the branch insights assistant button (bottom-right) in admin and
        operator layouts. Hidden by default until enabled for this organization.
      </p>
      <div className="min-w-0 max-w-xl rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <MenuOrderVisibilityRow
          label="Assistant button"
          visible={isAssistantWidgetVisible(opVisibilityState)}
          onToggle={(v) => opSetVisible(ASSISTANT_SHOW_WIDGET, v)}
        />
      </div>
    </section>
  );

  const renderAssistantUsage = () => <AssistantUsageSection />;

  const renderAppearance = () => (
    <section>
      <h2 className="mb-4 text-lg font-semibold text-slate-800 dark:text-white">
        Dark mode theme
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {DARK_THEMES.map((theme) => {
          const isActive = darkTheme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => setDarkTheme(theme.id)}
              className={`flex flex-col items-center gap-2 rounded-xl border-2 p-3 transition ${
                isActive
                  ? "border-primary-500 bg-primary-50 shadow-md dark:border-primary-400 dark:bg-primary-900/30"
                  : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-slate-500"
              }`}
            >
              <div className="flex h-8 w-full overflow-hidden rounded-lg">
                {theme.colors.map((c, i) => (
                  <div key={i} className="flex-1" style={{ backgroundColor: c }} />
                ))}
              </div>
              <span className={`text-sm font-medium ${isActive ? "text-primary-700 dark:text-primary-300" : "text-slate-700 dark:text-slate-300"}`}>
                {theme.name}
              </span>
              {isActive && (
                <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                  Active
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );

  const renderToastSettings = () => {
    const showDuration = isToastTimeVisible(adminLabels);
    return (
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
          Toast notifications
        </h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Control notification popup display options and execution timing indicators.
        </p>
        <div className="min-w-0 max-w-xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <div className="flex items-center justify-between gap-4">
            <div>
              <label
                htmlFor="toggle-toast-time"
                className="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
              >
                Show action time in toasts
              </label>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Display execution time badges (e.g. &bull; 40ms or &bull; 1.2s) and timing details when actions complete.
              </p>
            </div>
            <input
              id="toggle-toast-time"
              type="checkbox"
              checked={showDuration}
              onChange={(e) =>
                setToastTimeVisible(e.target.checked, (k, v) => setAdminLabel(k, v))
              }
              className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:checked:bg-primary-500 cursor-pointer"
            />
          </div>
        </div>
      </section>
    );
  };

  const renderPosExpandedSettings = () => {
    const isExpandedDefault = isPosExpandedByDefault(adminLabels);
    const activeLayout = getPosLayout(adminLabels);
    const isVerticalCategoryCardVisible = isPosVerticalCategoryCardVisible(adminLabels);
    const isSelectedCategoryLabelVisible = isPosSelectedCategoryLabelVisible(adminLabels);

    const layoutOptions: {
      id: PosLayoutOption;
      title: string;
      description: string;
      badge: string;
    }[] = [
      {
        id: "standard",
        title: "Existing POS layout",
        description:
          "Horizontal category tabs along the top with an auto-responsive product grid and right-hand order panel.",
        badge: "Classic",
      },
      {
        id: "vertical-category",
        title: "Vertical category POS layout",
        description:
          "Full-height outlined vertical category navigation on the left, locked four-column product grid in the center, and order panel.",
        badge: "New 3-zone",
      },
    ];

    return (
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
          POS layout
        </h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Choose your preferred POS terminal layout and default display mode.
        </p>

        {/* Layout Options Cards */}
        <div className="mb-6 grid max-w-2xl grid-cols-1 gap-3.5 sm:grid-cols-2">
          {layoutOptions.map((opt) => {
            const isSelected = activeLayout === opt.id;
            return (
              <div
                key={opt.id}
                role="button"
                tabIndex={0}
                onClick={() =>
                  setPosLayout(opt.id, (k, v) => setAdminLabel(k, v))
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setPosLayout(opt.id, (k, v) => setAdminLabel(k, v));
                  }
                }}
                className={`relative flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition text-left select-none ${
                  isSelected
                    ? "border-primary-500 bg-primary-50/40 ring-2 ring-primary-500/20 dark:border-primary-400 dark:bg-primary-950/20 dark:ring-primary-400/20"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {opt.title}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isSelected
                          ? "bg-primary-100 text-primary-800 dark:bg-primary-900/60 dark:text-primary-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {opt.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {opt.description}
                  </p>
                </div>
                <div className="mt-4 flex items-center gap-2">
                  <input
                    type="radio"
                    name="pos-layout-option"
                    id={`pos-layout-${opt.id}`}
                    aria-label={opt.title}
                    checked={isSelected}
                    onChange={() =>
                      setPosLayout(opt.id, (k, v) => setAdminLabel(k, v))
                    }
                    className="h-4 w-4 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 cursor-pointer"
                  />
                  <label
                    htmlFor={`pos-layout-${opt.id}`}
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {isSelected ? "Active layout" : "Select layout"}
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        {/* Appearance Toggles */}
        <div className="min-w-0 max-w-2xl rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <label
                htmlFor="toggle-pos-expanded-default"
                className="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
              >
                Launch POS expanded by default
              </label>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Automatically opens the POS terminal in full-screen expanded view, hiding sidebars and headers for a dedicated cashier experience.
              </p>
            </div>
            <input
              id="toggle-pos-expanded-default"
              type="checkbox"
              checked={isExpandedDefault}
              onChange={(e) =>
                setPosExpandedByDefault(e.target.checked, (k, v) => setAdminLabel(k, v))
              }
              className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:checked:bg-primary-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-700/60">
            <div>
              <label
                htmlFor="toggle-pos-vertical-category-card"
                className="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
              >
                Show container background and title for vertical categories
              </label>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Encloses vertical categories in a card container with the &quot;Categories&quot; heading. Turn off to display menu buttons alone without outer background or title.
              </p>
            </div>
            <input
              id="toggle-pos-vertical-category-card"
              type="checkbox"
              checked={isVerticalCategoryCardVisible}
              onChange={(e) =>
                setPosVerticalCategoryCardVisible(
                  e.target.checked,
                  (k, v) => setAdminLabel(k, v)
                )
              }
              className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:checked:bg-primary-500 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-700/60">
            <div>
              <label
                htmlFor="toggle-pos-selected-category-label"
                className="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
              >
                Show selected category label
              </label>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Displays the active category indicator badge above the product grid. Turn off to hide the selected category label.
              </p>
            </div>
            <input
              id="toggle-pos-selected-category-label"
              type="checkbox"
              checked={isSelectedCategoryLabelVisible}
              onChange={(e) =>
                setPosSelectedCategoryLabelVisible(
                  e.target.checked,
                  (k, v) => setAdminLabel(k, v)
                )
              }
              className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:checked:bg-primary-500 cursor-pointer"
            />
          </div>
        </div>
      </section>
    );
  };

  const renderPosItemImageBgSettings = () => {
    const isDummyBgEnabled = isPosDummyImageBgForUploaded(adminLabels);
    const isBadgeEnabled = isPosDummyImageBgShowBadge(adminLabels);
    const activeBrand = (orgName || "Your business").trim();

    return (
      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-800 dark:text-white">
          POS item image background
        </h2>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          Choose whether uploaded product images on POS cards display with the dummy item dark glow background or standard clean white background.
        </p>

        <div className="grid max-w-4xl grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Controls */}
          <div className="min-w-0 lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <label
                  htmlFor="toggle-pos-dummy-image-bg"
                  className="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
                >
                  Use dummy item background for uploaded images
                </label>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Applies the dark gradient canvas with ambient amber spotlight (from the dummy POS product card) behind all uploaded item images instead of a plain white background.
                </p>
              </div>
              <input
                id="toggle-pos-dummy-image-bg"
                type="checkbox"
                checked={isDummyBgEnabled}
                onChange={(e) =>
                  setPosDummyImageBgForUploaded(
                    e.target.checked,
                    (k, v) => setAdminLabel(k, v)
                  )
                }
                className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:checked:bg-primary-500 cursor-pointer"
              />
            </div>

            {isDummyBgEnabled && (
              <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-700/60">
                <div>
                  <label
                    htmlFor="toggle-pos-dummy-image-badge"
                    className="block text-sm font-medium text-slate-900 dark:text-white cursor-pointer"
                  >
                    Show brand stamp badge on image background
                  </label>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Displays the brand stamp badge (&quot;• {activeBrand.toUpperCase()} •&quot;) at the bottom of the card image area, matching the dummy POS placeholder.
                  </p>
                </div>
                <input
                  id="toggle-pos-dummy-image-badge"
                  type="checkbox"
                  checked={isBadgeEnabled}
                  onChange={(e) =>
                    setPosDummyImageBgShowBadge(
                      e.target.checked,
                      (k, v) => setAdminLabel(k, v)
                    )
                  }
                  className="h-5 w-5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:checked:bg-primary-500 cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Live Preview Card */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/40">
            <span className="mb-2 text-[11px] font-bold tracking-wide uppercase text-slate-400 dark:text-slate-500">
              POS Card Live Preview
            </span>
            <div className="w-56 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-800">
              <div
                className={`relative aspect-[16/9] w-full overflow-hidden flex items-center justify-center ${
                  isDummyBgEnabled ? "bg-[#0f172a]" : "bg-white dark:bg-white"
                }`}
              >
                {isDummyBgEnabled && (
                  <ItemDummyBackground
                    showBadge={isBadgeEnabled}
                    brandName={activeBrand}
                  />
                )}
                {/* Sample product illustration */}
                <div className={`relative z-10 flex items-center justify-center h-full w-full ${isDummyBgEnabled ? "p-2" : "p-1.5"}`}>
                  <svg
                    viewBox="0 0 60 80"
                    className="h-20 w-auto drop-shadow-md"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path
                      d="M22 6h16v10l6 8v50H16V24l6-8V6z"
                      fill="#0ea5e9"
                      fillOpacity="0.85"
                      stroke="#0284c7"
                      strokeWidth="2"
                    />
                    <rect x="20" y="38" width="20" height="22" rx="3" fill="#ffffff" fillOpacity="0.9" />
                    <rect x="23" y="44" width="14" height="2.5" rx="1" fill="#0284c7" />
                    <rect x="24" y="49" width="12" height="2" rx="1" fill="#64748b" />
                    <rect x="25" y="2" width="10" height="5" rx="1.5" fill="#f59e0b" />
                  </svg>
                </div>
                {/* Stock badge */}
                <div className="absolute top-2 left-2 z-10">
                  <span className="inline-flex items-center rounded-lg bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs border border-emerald-400/30">
                    25 in stock
                  </span>
                </div>
              </div>
              <div className="flex flex-col justify-between px-2.5 pt-2 pb-2.5">
                <div className="flex items-start justify-between gap-1.5">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    Sample product
                  </h3>
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold text-slate-900 dark:bg-slate-700 dark:text-white">
                    Ksh 300
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[10px] text-slate-400">SKU: PROD-01</span>
                  <span className="inline-flex items-center rounded-lg bg-primary-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs">
                    Add
                  </span>
                </div>
              </div>
            </div>
            <span className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
              {isDummyBgEnabled
                ? "Uploaded images sit in the amber spotlight"
                : "Standard clean white background"}
            </span>
          </div>
        </div>
      </section>
    );
  };

  const sections: SettingsSection[] = [
      {
        id: "top-nav",
        tabId: "top-bar",
        tabLabel: "Top bar",
        title: "Top navigation bar",
        description:
          "System logo and app name (shown in header, operator bar). Home, Admin, Operator, Org links. Database values (org dropdown, user name) are shown as-is.",
        keywords: [
          "logo",
          "upload",
          "system logo",
          "app name",
          "store name",
          "brand",
          "header",
          "top bar",
          "home",
          "admin",
          "operator",
          "counter",
          "pos",
          "org",
          "organization",
          "visibility",
          "labels",
          ...HEADER_NAV_ITEMS.map((i) => i.label),
        ],
        render: renderTopNav,
      },
      {
        id: "admin-sidebar",
        tabId: "admin-sidebar",
        tabLabel: "Admin sidebar",
        title: "Admin sidebar",
        description:
          "Configure visible menu items and custom labels for the admin navigation sidebar across all functional groups.",
        keywords: [
          "admin",
          "sidebar",
          "menu",
          "navigation",
          "dashboard",
          ...adminNavGroups.flatMap((g) => [g.label, ...g.items.map((i) => i.label)]),
        ],
        render: renderAdminSidebar,
      },
      {
        id: "operator-sidebar",
        tabId: "operator-sidebar",
        tabLabel: "Operator sidebar",
        title: "Operator sidebar",
        description:
          "Configure visible menu items and custom labels for the operator navigation sidebar.",
        keywords: [
          "operator",
          "sidebar",
          "menu",
          "navigation",
          "counter",
          "cashier",
          ...operatorNavGroups.flatMap((g) => [g.label, ...g.items.map((i) => i.label)]),
        ],
        render: renderOperatorSidebar,
      },
      {
        id: "pos-screen",
        tabId: "pos",
        tabLabel: "POS & features",
        title: "POS (operator)",
        description:
          "Show or hide elements on the operator POS screen: order type (Dine-in / Takeaway / Delivery), table selector, the item list (categories and search), and the Hide OOS toggle.",
        keywords: [
          "pos",
          "operator",
          "order type",
          "dine-in",
          "takeaway",
          "delivery",
          "table selector",
          "item list",
          "categories",
          "search",
          "hide oos",
          "out of stock",
          "cashier",
        ],
        render: renderPos,
      },
      {
        id: "stock-count",
        tabId: "pos",
        tabLabel: "POS & features",
        title: "Standard stock count",
        description:
          "Show or hide toolbar buttons on the operator standard stock taking page.",
        keywords: [
          "stock count",
          "standard stock taking",
          "download",
          "save",
          "reconcile inventory",
          "record sales",
          "inventory",
          "operator",
          "pdf",
        ],
        render: renderStockCount,
      },
      {
        id: "barcode",
        tabId: "pos",
        tabLabel: "POS & features",
        title: "Barcode (per screen)",
        description:
          "Show or hide barcode scan / barcode field on each screen. When hidden, the barcode input is not shown on that screen.",
        keywords: [
          "barcode",
          "scan",
          "scanner",
          "goods receipt",
          "add stock",
          "catalog",
          "items",
          "pos",
          "admin",
          "operator",
        ],
        render: renderBarcode,
      },
      {
        id: "stock-receiving",
        tabId: "pos",
        tabLabel: "POS & features",
        title: "Stock receiving (Add stock)",
        description:
          "Limit quantities when receiving stock to prevent fat-finger entry errors. Configure maximum default quantity (e.g. 100, 200) and digit constraints.",
        keywords: [
          "stock",
          "add stock",
          "qty",
          "quantity",
          "maximum",
          "limit",
          "goods receipt",
          "inventory",
          "receive",
          "default qty",
          "max qty",
          "digits",
        ],
        render: renderStockReceiving,
      },
      {
        id: "form-customization",
        tabId: "forms",
        tabLabel: "Forms & sheets",
        title: "Forms & sheets",
        description:
          "Configure data capture sheets and forms across the system: hide or reveal fields, rename field labels, rearrange field order, and toggle or customize input placeholders.",
        keywords: [
          "form",
          "forms",
          "sheet",
          "sheets",
          "field",
          "fields",
          "label",
          "labels",
          "rename",
          "rearrange",
          "reorder",
          "order",
          "hide",
          "reveal",
          "placeholder",
          "placeholders",
          "expense",
          "debt",
          "item",
          "catalog",
          "supplier",
          "category",
          "branch",
          "staff",
          "table",
          "utility",
          ...FORM_LIST.flatMap((f) => [f.title.toLowerCase(), f.sheetTitle.toLowerCase()]),
        ],
        render: renderForms,
      },
      {
        id: "table-customization",
        tabId: "tables",
        tabLabel: "Tables & lists",
        title: "Tables & lists",
        description:
          "Customize datatable column names, display positions, visibility, density, row numbers, and zebra striping across all system lists and reports.",
        keywords: [
          "table",
          "tables",
          "datatable",
          "datatables",
          "column",
          "columns",
          "rename",
          "reorder",
          "position",
          "density",
          "compact",
          "comfortable",
          "spacious",
          "zebra",
          "striping",
          "row numbers",
          "items",
          "sales",
          "receipts",
          "shifts",
          "z-reports",
          "inventory",
          "grn",
          "stock",
          "debts",
          "expenses",
          "staff",
          ...TABLE_LIST.map((t) => t.title.toLowerCase()),
        ],
        render: renderTables,
      },
      {
        id: "mpesa",
        tabId: "mpesa",
        tabLabel: "M-Pesa",
        title: "M-Pesa settings",
        description:
          "Configure Safaricom Daraja M-PESA STK Push, C2B integration, credentials, paybill, till numbers, and branch overrides.",
        keywords: [
          "mpesa",
          "m-pesa",
          "safaricom",
          "daraja",
          "stk",
          "stk push",
          "c2b",
          "shortcode",
          "till number",
          "paybill",
          "sandbox",
          "production",
          "consumer key",
          "consumer secret",
          "passkey",
          "callback",
          "payment",
          "credentials",
          "branch",
        ],
        render: renderMpesa,
      },
      {
        id: "audit",
        tabId: "audit",
        tabLabel: "Audit trail",
        title: "Audit trail & permissions",
        description:
          "Enable or disable the Audit trail menu in the sidebar, configure retention, and manage staff audit permissions.",
        keywords: ["audit", "trail", "logs", "security", "compliance", "permissions", "retention"],
        render: () => <AuditSettingsSection />,
      },
      {
        id: "assistant",
        tabId: "assistant",
        tabLabel: "AI assistant",
        title: "XPOS assistant",
        description:
          "Show or hide the branch insights assistant button (bottom-right) in admin and operator layouts. Hidden by default until enabled for this organization.",
        keywords: [
          "assistant",
          "xpos assistant",
          "ai",
          "button",
          "widget",
          "branch insights",
          "copilot",
          "floating",
        ],
        render: renderAssistant,
      },
      {
        id: "assistant-usage",
        tabId: "assistant",
        tabLabel: "AI assistant",
        title: "AI usage & governance",
        description:
          "Branch-scoped assistant queries are logged with tool name, latency, and optional LLM routing. LLM model and token budget are configured on the server.",
        keywords: [
          "ai usage",
          "governance",
          "queries",
          "tokens",
          "llm",
          "routing",
          "daily cap",
          "token budget",
          "intents",
          "top intents",
        ],
        render: renderAssistantUsage,
      },
      {
        id: "appearance",
        tabId: "appearance",
        tabLabel: "Appearance",
        title: "Dark mode theme",
        description:
          "Choose from 13 dark theme variants for the user interface.",
        keywords: [
          "theme",
          "dark mode",
          "appearance",
          "palette",
          "color",
          "styling",
          ...DARK_THEMES.map((t) => t.name),
          ...DARK_THEMES.map((t) => t.id),
        ],
        render: renderAppearance,
      },
      {
        id: "pos-expanded-settings",
        tabId: "appearance",
        tabLabel: "Appearance",
        title: "POS layout",
        description:
          "Configure default POS layout. Launch POS in full-screen expanded view by default.",
        keywords: [
          "pos",
          "layout",
          "fullscreen",
          "full screen",
          "expanded",
          "expand",
          "appearance",
          "screen",
          "cashier",
          "terminal",
        ],
        render: renderPosExpandedSettings,
      },
      {
        id: "toast-settings",
        tabId: "appearance",
        tabLabel: "Appearance",
        title: "Toast notifications",
        description:
          "Configure toast notifications. Show or hide action completion time (ms / seconds) badge and details.",
        keywords: [
          "toast",
          "toasts",
          "notification",
          "notifications",
          "time",
          "timer",
          "duration",
          "timing",
          "ms",
          "seconds",
          "speed",
          "latency",
          "alert",
          "alerts",
        ],
        render: renderToastSettings,
      },
      {
        id: "pos-item-image-bg",
        tabId: "appearance",
        tabLabel: "Appearance",
        title: "POS item image background",
        description:
          "Use the dark ambient glow background (from the dummy POS product card) behind all uploaded item images on POS cards instead of plain white.",
        keywords: [
          "dummy",
          "background",
          "dummy background",
          "dummy item background",
          "dummy pos item image",
          "pos item",
          "pos item image",
          "item image",
          "uploaded images",
          "stone pub",
          "product image",
          "card background",
          "amber glow",
          "placeholder",
          "photo background",
          "card appearance",
        ],
        render: renderPosItemImageBgSettings,
      },
    ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;
  const queryWords = useMemo(
    () => normalizedQuery.split(/\s+/).filter(Boolean),
    [normalizedQuery]
  );

  const matchingSections = useMemo(() => {
    if (!isSearching) return [];
    return sections.filter((s) => {
      if (s.title.toLowerCase().includes(normalizedQuery)) return true;
      if (s.description.toLowerCase().includes(normalizedQuery)) return true;
      if (s.tabLabel.toLowerCase().includes(normalizedQuery)) return true;
      if (s.keywords.some((k) => k.toLowerCase().includes(normalizedQuery))) return true;
      if (queryWords.length > 1) {
        const searchable = `${s.title} ${s.description} ${s.tabLabel} ${s.keywords.join(" ")}`.toLowerCase();
        return queryWords.every((word) => searchable.includes(word));
      }
      return false;
    });
  }, [isSearching, normalizedQuery, queryWords, sections]);

  const tabMatchCounts = useMemo(() => {
    if (!isSearching) return new Map<SettingsTabId, number>();
    const counts = new Map<SettingsTabId, number>();
    for (const s of matchingSections) {
      counts.set(s.tabId, (counts.get(s.tabId) ?? 0) + 1);
    }
    return counts;
  }, [isSearching, matchingSections]);

  const tabsWithBadges = useMemo(() => {
    if (!isSearching) return SETTINGS_TABS;
    return SETTINGS_TABS.map((tab) => {
      const count = tabMatchCounts.get(tab.id as SettingsTabId) ?? 0;
      return {
        ...tab,
        badge: count > 0 ? count : undefined,
      };
    });
  }, [isSearching, tabMatchCounts]);

  if (needsOrgSelection) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader
          title="Settings"
          icon={Settings}
          fallbackTo="/admin"
        />
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-amber-800 dark:border-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          Select an organization from the header dropdown to configure sidebar visibility. Settings are stored per organization and sync across all devices.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        title="Settings"
        icon={Settings}
        fallbackTo="/admin"
      />

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Configure navigation, custom menu labels, and feature visibility.
          <br />
          Settings are saved per organization and sync across all devices.
        </p>
        <div className="relative w-full shrink-0 sm:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sections or settings…"
            aria-label="Search sections or settings"
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-9 text-sm text-slate-900 placeholder-slate-400 shadow-sm transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <AdminTabList
        tabListId="settings-tabs"
        ariaLabel="Settings sections"
        tabs={tabsWithBadges}
        activeTab={activeTab}
        onTabChange={(id) => handleTabSelect(id as SettingsTabId)}
      />

      {!isSearching ? (
        <div className="pt-6 flex flex-col gap-8">
          {sections
            .filter((s) => s.tabId === activeTab)
            .map((s) => (
              <div key={s.id}>{s.render()}</div>
            ))}
        </div>
      ) : (
        <div className="pt-6 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Found{" "}
              <span className="font-semibold text-slate-900 dark:text-white">
                {matchingSections.length}
              </span>{" "}
              {matchingSections.length === 1 ? "section" : "sections"} matching &ldquo;
              <span className="font-semibold text-primary-600 dark:text-primary-400">
                {searchQuery}
              </span>
              &rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="text-xs font-semibold text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300"
            >
              Clear search
            </button>
          </div>

          {matchingSections.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-800">
              <Search className="mx-auto h-10 w-10 text-slate-400 dark:text-slate-500" />
              <h3 className="mt-4 text-base font-semibold text-slate-800 dark:text-white">
                No settings sections found
              </h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                No sections or settings matched &ldquo;{searchQuery}&rdquo;. Try searching for &ldquo;sidebar&rdquo;, &ldquo;logo&rdquo;, &ldquo;mpesa&rdquo;, &ldquo;barcode&rdquo;, &ldquo;table&rdquo;, &ldquo;stock&rdquo;, or &ldquo;theme&rdquo;.
              </p>
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-medium text-white hover:bg-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                >
                  <X className="h-4 w-4" />
                  Clear search
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              {matchingSections.map((section) => (
                <div
                  key={section.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-6 dark:border-slate-700 dark:bg-slate-900/30"
                >
                  <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-700">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      Tab: {section.tabLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTabSelect(section.tabId)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400 dark:hover:text-primary-300"
                    >
                      Go to tab &rarr;
                    </button>
                  </div>
                  {section.render()}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
