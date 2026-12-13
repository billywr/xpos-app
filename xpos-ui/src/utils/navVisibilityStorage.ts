import type { NavVisibilityResponse } from "@/api/navVisibility";

const STORAGE_PREFIX = "xpos_nav_visibility_v1_";

function isRecordOf<T>(
  value: unknown,
  guard: (v: unknown) => v is T
): value is Record<string, T> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every(guard);
}

function isBoolean(v: unknown): v is boolean {
  return typeof v === "boolean";
}

function isString(v: unknown): v is string {
  return typeof v === "string";
}

export function getStoredNavVisibility(orgId: string): NavVisibilityResponse | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${orgId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NavVisibilityResponse> | null;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      admin: isRecordOf(parsed.admin, isBoolean) ? parsed.admin : {},
      operator: isRecordOf(parsed.operator, isBoolean) ? parsed.operator : {},
      header: isRecordOf(parsed.header, isBoolean) ? parsed.header : {},
      adminLabels: isRecordOf(parsed.adminLabels, isString) ? parsed.adminLabels : {},
      operatorLabels: isRecordOf(parsed.operatorLabels, isString) ? parsed.operatorLabels : {},
      headerLabels: isRecordOf(parsed.headerLabels, isString) ? parsed.headerLabels : {},
    };
  } catch {
    return null;
  }
}

export function setStoredNavVisibility(orgId: string, data: NavVisibilityResponse): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${orgId}`, JSON.stringify(data));
  } catch {
    /* ignore storage quota errors */
  }
}
