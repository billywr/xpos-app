/**
 * Stock receiving (Goods Receipt / Add stock) configuration and limits.
 * Protects against fat-finger errors (e.g. typing 10000 instead of 10 or 100).
 */

export const STOCK_RECEIPT_MAX_QTY_KEY = "admin.goods_receipt.max_qty";
export const STOCK_RECEIPT_DIGITS_ONLY_KEY = "admin.goods_receipt.digits_only";
export const STOCK_RECEIPT_SHOW_LIMIT_KEY = "admin.goods_receipt.show_limit";

/** Default max quantity when not configured: 99 (2 digits). */
export const DEFAULT_STOCK_RECEIPT_MAX_QTY = 99;

/** Quick preset options available in the Settings page. */
export const STOCK_RECEIPT_QTY_PRESETS = [
  { label: "99 (2 digits)", value: 99 },
  { label: "100", value: 100 },
  { label: "200", value: 200 },
  { label: "500", value: 500 },
  { label: "1,000", value: 1000 },
] as const;

/**
 * Returns the configured maximum stock receiving quantity per line.
 * Defaults to 99 (2 digits) if not configured or invalid.
 */
export function getStockReceiptMaxQty(
  labels: Record<string, string> | undefined | null
): number {
  if (!labels) return DEFAULT_STOCK_RECEIPT_MAX_QTY;
  const raw = labels[STOCK_RECEIPT_MAX_QTY_KEY];
  if (raw) {
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return DEFAULT_STOCK_RECEIPT_MAX_QTY;
}

/**
 * Returns whether stock receiving quantities are limited to whole digits only (0-9).
 * Defaults to true.
 */
export function isStockReceiptDigitsOnly(
  labels: Record<string, string> | undefined | null
): boolean {
  if (!labels) return true;
  const raw = labels[STOCK_RECEIPT_DIGITS_ONLY_KEY];
  if (raw === "false") return false;
  return true;
}

/**
 * Returns whether the maximum quantity badge is displayed in the Add stock form.
 * Defaults to false (hidden).
 */
export function isStockReceiptShowLimit(
  labels: Record<string, string> | undefined | null
): boolean {
  if (!labels) return false;
  return labels[STOCK_RECEIPT_SHOW_LIMIT_KEY] === "true";
}

/**
 * Sanitizes quantity input as the user types.
 * - Strips non-digits when digitsOnly is true (or non-numbers when false).
 * - Formats with comma thousands separators (e.g. 1,000).
 * - If the entered numeric value exceeds maxQty, it flips back to maxQty.
 */
export function sanitizeStockReceiptQty(
  input: string,
  maxQty: number,
  digitsOnly: boolean = true
): string {
  if (!input) return "";

  if (digitsOnly) {
    const digits = input.replace(/\D/g, "");
    if (!digits) return "";
    const num = parseInt(digits, 10);
    if (Number.isNaN(num)) return "";
    if (num > maxQty) {
      return maxQty.toLocaleString("en-US");
    }
    return num.toLocaleString("en-US");
  }

  // When digitsOnly is false (decimal quantities permitted)
  const cleaned = input.replace(/[^\d.]/g, "");
  if (!cleaned) return "";

  const parts = cleaned.split(".");
  const intStr = parts[0];
  const decStr = parts.length > 1 ? parts.slice(1).join("").slice(0, 2) : undefined;

  const numVal = parseFloat((intStr || "0") + (decStr !== undefined ? "." + decStr : ""));
  if (!Number.isNaN(numVal) && numVal > maxQty) {
    return maxQty.toLocaleString("en-US");
  }

  const intNum = intStr ? parseInt(intStr, 10) : 0;
  const formattedInt = intStr ? intNum.toLocaleString("en-US") : "0";

  if (decStr !== undefined) {
    if (decStr === "" && input.endsWith(".")) {
      return `${formattedInt}.`;
    }
    return `${formattedInt}.${decStr}`;
  }

  return formattedInt;
}

/** Default receipt quantity for standard items without a custom default or special category. */
export const DEFAULT_STOCK_RECEIPT_QTY = "5";

/** Default receipt quantity for keg items (standard 50L barrel in Kenya bar operations). */
export const DEFAULT_KEG_RECEIPT_QTY = "50";

/** Default receipt quantity for soda items (standard 24-bottle crate). */
export const DEFAULT_SODA_RECEIPT_QTY = "24";

/** Maximum receipt quantity allowed for keg items when the global limit is lower. */
export const KEG_STOCK_RECEIPT_MAX_QTY = 150;

/**
 * Checks whether an item represents a Keg (e.g. "KEG", "Senator Keg", "Tusker Keg", "Balozi Keg").
 * In Kenya bar operations, keg beer is delivered and counted in standard 50-litre barrels.
 */
export function isKegItem(
  item?: { name?: string | null; sku?: string | null } | null
): boolean {
  if (!item) return false;
  const nameMatch = item.name ? /\bkeg\b/i.test(item.name) : false;
  const skuMatch = item.sku ? /\bkeg\b/i.test(item.sku) : false;
  return nameMatch || skuMatch;
}

/**
 * Checks whether an item represents a Soda (by name, SKU, or category name e.g. "Soda" / "Sodas").
 * In Kenya bar operations, soda is commonly received in standard 24-unit crates.
 */
export function isSodaItem(
  item?: { name?: string | null; sku?: string | null } | null,
  categoryName?: string | null
): boolean {
  if (!item && !categoryName) return false;
  const nameMatch = item?.name ? /\bsodas?\b/i.test(item.name) : false;
  const skuMatch = item?.sku ? /\bsodas?\b/i.test(item.sku) : false;
  const categoryMatch = categoryName ? /\bsodas?\b/i.test(categoryName) : false;
  return nameMatch || skuMatch || categoryMatch;
}

/**
 * Returns the smart fallback stock receipt quantity when a catalog item has no explicit
 * `defaultStockReceiptQty` saved: 50 for keg, 24 for soda, and 5 otherwise.
 */
export function getSuggestedStockReceiptQty(
  item?: { name?: string | null; sku?: string | null } | null,
  categoryName?: string | null
): string {
  if (isKegItem(item)) return DEFAULT_KEG_RECEIPT_QTY;
  if (isSodaItem(item, categoryName)) return DEFAULT_SODA_RECEIPT_QTY;
  return DEFAULT_STOCK_RECEIPT_QTY;
}

/**
 * Resolves the default stock receipt quantity for an item in Add stock:
 * prefers the item's saved `defaultStockReceiptQty` when positive, otherwise falls back
 * to 50 for keg, 24 for soda, or 5 for other items.
 */
export function getDefaultStockReceiptQty(
  item?: {
    name?: string | null;
    sku?: string | null;
    defaultStockReceiptQty?: number | null;
  } | null,
  categoryName?: string | null
): string {
  if (!item) return "";
  if (item.defaultStockReceiptQty != null && item.defaultStockReceiptQty > 0) {
    return String(item.defaultStockReceiptQty);
  }
  return getSuggestedStockReceiptQty(item, categoryName);
}

/**
 * Returns the effective maximum stock receiving quantity for a given item.
 * Keg items allow up to at least {@link KEG_STOCK_RECEIPT_MAX_QTY} (150),
 * and any explicit `defaultStockReceiptQty` on the item is also permitted.
 */
export function getEffectiveStockReceiptMaxQty(
  maxQty: number,
  item?: {
    name?: string | null;
    sku?: string | null;
    defaultStockReceiptQty?: number | null;
  } | null
): number {
  const kegOrGlobalMax = isKegItem(item)
    ? Math.max(maxQty, KEG_STOCK_RECEIPT_MAX_QTY)
    : maxQty;
  const customDefault =
    item?.defaultStockReceiptQty != null && item.defaultStockReceiptQty > 0
      ? item.defaultStockReceiptQty
      : 0;
  return Math.max(kegOrGlobalMax, customDefault);
}

