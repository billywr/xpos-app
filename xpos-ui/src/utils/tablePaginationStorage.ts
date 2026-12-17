/**
 * Persistence helpers for table pagination (page size / rows per page).
 *
 * Resolution order for a table's page size:
 * 1. User's per-table override (picked in the table's page-size dropdown), but only
 *    while the admin default it was chosen under is still in effect.
 * 2. Admin default configured in Settings → Tables & lists (registered by the
 *    TableCustomizationProvider via {@link setAdminTablePageSizeDefaults}).
 * 3. The page's hard-coded fallback.
 *
 * Overrides are strictly per table — choosing a size in one table never affects others.
 * Cleared on logout.
 */

const STORAGE_PREFIX = "xpos-table-page-size:";

/**
 * Maps pagination storage keys used by pages to table customization registry ids
 * where the two differ.
 */
const STORAGE_KEY_TO_TABLE_ID: Record<string, string> = {
  debts: "customer-debts",
  "debts-panel": "customer-debts",
  "repayments-panel": "debt-repayments",
  "expenses-panel": "misc-expenses",
  utilities: "recurring-utilities",
  "stock-taking-schedules": "stock-schedules",
};

let adminDefaults: Record<string, number> = {};

/** Registers admin-configured default page sizes keyed by registry table id. */
export function setAdminTablePageSizeDefaults(defaults: Record<string, number>): void {
  adminDefaults = { ...defaults };
}

export function resolveTableIdForStorageKey(key?: string): string | undefined {
  if (!key) return undefined;
  return STORAGE_KEY_TO_TABLE_ID[key] ?? key;
}

/** Returns the admin default page size for a storage key, if one is registered. */
export function getAdminTablePageSize(tableKey?: string): number | undefined {
  const id = resolveTableIdForStorageKey(tableKey);
  return id ? adminDefaults[id] : undefined;
}

function storageKey(key?: string): string {
  return key ? `${STORAGE_PREFIX}${key}` : `${STORAGE_PREFIX}global`;
}

function resolveClosestOption(size: number, sizeOptions: number[]): number {
  if (sizeOptions.length === 0) return size;
  if (sizeOptions.includes(size)) return size;

  let closest = sizeOptions[0];
  let minDiff = Math.abs(size - closest);
  for (let i = 1; i < sizeOptions.length; i++) {
    const diff = Math.abs(size - sizeOptions[i]);
    if (diff < minDiff) {
      minDiff = diff;
      closest = sizeOptions[i];
    }
  }
  return closest;
}

interface StoredValue {
  size: number;
  base: number | null;
}

function readStorageValue(key: string): StoredValue | null {
  try {
    const raw = sessionStorage.getItem(key) ?? localStorage.getItem(key);
    if (!raw) return null;
    const [sizeRaw, baseRaw] = raw.split("@");
    const size = parseInt(sizeRaw, 10);
    if (isNaN(size) || size <= 0) return null;
    const base = baseRaw ? parseInt(baseRaw, 10) : NaN;
    return { size, base: isNaN(base) ? null : base };
  } catch {
    return null;
  }
}

/**
 * Returns whether a user page-size override is stored for the table.
 */
export function hasStoredTablePageSize(tableKey?: string): boolean {
  if (!tableKey) return false;
  return readStorageValue(storageKey(tableKey)) !== null;
}

/**
 * Get the effective page size for a table.
 */
export function getStoredTablePageSize(
  tableKey?: string,
  fallbackSize = 20,
  sizeOptions?: number[]
): number {
  const clamp = (n: number) =>
    sizeOptions && sizeOptions.length > 0 ? resolveClosestOption(n, sizeOptions) : n;

  const admin = getAdminTablePageSize(tableKey);
  if (tableKey) {
    const stored = readStorageValue(storageKey(tableKey));
    // An override only applies while the admin default it was made under is unchanged.
    if (stored && (admin === undefined || stored.base === admin)) {
      return clamp(stored.size);
    }
  }
  if (admin !== undefined) return clamp(admin);
  return fallbackSize;
}

/**
 * Persist a user-selected page size for a specific table only.
 */
export function setStoredTablePageSize(size: number, tableKey?: string): void {
  if (typeof size !== "number" || isNaN(size) || size <= 0) return;
  if (!tableKey || tableKey === "global") return;

  const admin = getAdminTablePageSize(tableKey);
  const val = admin !== undefined ? `${size}@${admin}` : String(size);
  try {
    const specificKey = storageKey(tableKey);
    sessionStorage.setItem(specificKey, val);
    localStorage.setItem(specificKey, val);
  } catch {
    // Storage unavailable
  }
}

/**
 * Clear all persisted pagination entries from both sessionStorage and localStorage.
 * Should be called upon logout or session invalidation.
 */
export function clearAllStoredTablePageSize(): void {
  try {
    const sessionKeys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) {
        sessionKeys.push(key);
      }
    }
    sessionKeys.forEach((k) => sessionStorage.removeItem(k));

    const localKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(STORAGE_PREFIX)) {
        localKeys.push(key);
      }
    }
    localKeys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Storage unavailable
  }
}
