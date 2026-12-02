import { beforeEach, describe, expect, it } from "vitest";
import {
  clearAllStoredTablePageSize,
  getStoredTablePageSize,
  hasStoredTablePageSize,
  setStoredTablePageSize,
  setAdminTablePageSizeDefaults,
} from "./tablePaginationStorage";

describe("tablePaginationStorage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("returns fallbackSize when nothing is stored", () => {
    expect(getStoredTablePageSize("items", 15)).toBe(15);
    expect(getStoredTablePageSize(undefined, 25)).toBe(25);
    expect(hasStoredTablePageSize("items")).toBe(false);
    expect(hasStoredTablePageSize()).toBe(false);
  });

  it("persists per-table size without leaking to other tables", () => {
    setStoredTablePageSize(50, "items");
    expect(hasStoredTablePageSize("items")).toBe(true);
    expect(hasStoredTablePageSize("branches")).toBe(false);
    expect(getStoredTablePageSize("items", 15)).toBe(50);
    expect(getStoredTablePageSize("branches", 25)).toBe(25);
  });

  it("applies admin default and drops overrides made under an older default", () => {
    setAdminTablePageSizeDefaults({ "misc-expenses": 20 });
    expect(getStoredTablePageSize("expenses-panel", 50)).toBe(20);
    setStoredTablePageSize(100, "expenses-panel");
    expect(getStoredTablePageSize("expenses-panel", 50)).toBe(100);
    setAdminTablePageSizeDefaults({ "misc-expenses": 10 });
    expect(getStoredTablePageSize("expenses-panel", 50)).toBe(10);
    setAdminTablePageSizeDefaults({});
  });

  it("respects and clamps to sizeOptions if provided", () => {
    setStoredTablePageSize(25, "custom");

    // Exact match in sizeOptions
    expect(getStoredTablePageSize("custom", 10, [10, 25, 50, 100])).toBe(25);

    // Closest match when stored size is not in options
    expect(getStoredTablePageSize("custom", 10, [10, 20, 50])).toBe(20);
  });

  it("clears all stored sizes upon logout", () => {
    setStoredTablePageSize(10, "std-stock-count");
    setStoredTablePageSize(50, "inventory");

    expect(getStoredTablePageSize("std-stock-count", 15)).toBe(10);
    expect(getStoredTablePageSize("inventory", 20)).toBe(50);
    expect(hasStoredTablePageSize("std-stock-count")).toBe(true);

    clearAllStoredTablePageSize();

    expect(hasStoredTablePageSize("std-stock-count")).toBe(false);
    expect(hasStoredTablePageSize("inventory")).toBe(false);
    expect(getStoredTablePageSize("std-stock-count", 15)).toBe(15);
    expect(getStoredTablePageSize("inventory", 20)).toBe(20);
  });
});
