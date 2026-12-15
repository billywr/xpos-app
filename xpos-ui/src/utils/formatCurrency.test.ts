import { describe, it, expect } from "vitest";
import {
  formatCurrency,
  formatAmount,
  formatPercent,
  formatAmountWithCommas,
  parseFormattedAmount,
} from "./formatCurrency";

describe("formatCurrency", () => {
  it("formats positive amount as KES", () => {
    expect(formatCurrency(100)).toMatch(/100/);
    expect(formatCurrency(100)).toMatch(/KES|KSh|K/);
  });

  it("formats zero", () => {
    expect(formatCurrency(0)).toMatch(/0/);
  });

  it("formats decimal amount", () => {
    const s = formatCurrency(56.37);
    expect(s).toMatch(/56/);
    expect(s).toMatch(/37|\.37/);
  });

  it("accepts currency override", () => {
    const s = formatCurrency(10, "USD");
    expect(s).toMatch(/10/);
  });

  it("handles null, undefined, NaN safely", () => {
    expect(formatCurrency(null)).toMatch(/0\.00|0/);
    expect(formatCurrency(undefined)).toMatch(/0\.00|0/);
    expect(formatCurrency(Number.NaN)).toMatch(/0\.00|0/);
  });
});

describe("formatAmount", () => {
  it("formats whole amounts without cents and decimal amounts with cents", () => {
    expect(formatAmount(100)).toBe("100");
    expect(formatAmount(6000)).toBe("6,000");
    expect(formatAmount(900)).toBe("900");
    expect(formatAmount(100.5)).toBe("100.50");
    expect(formatAmount(100.567)).toBe("100.57");
    expect(formatAmount(900.25)).toBe("900.25");
  });

  it("handles null, undefined, NaN safely", () => {
    expect(formatAmount(null)).toBe("0");
    expect(formatAmount(undefined)).toBe("0");
    expect(formatAmount(Number.NaN)).toBe("0");
  });
});

describe("formatPercent", () => {
  it("formats percentages to 2 decimal places by default", () => {
    expect(formatPercent(25)).toBe("25.00%");
    expect(formatPercent(12.3456)).toBe("12.35%");
  });

  it("handles null, undefined, NaN safely", () => {
    expect(formatPercent(null)).toBe("0.00%");
    expect(formatPercent(undefined)).toBe("0.00%");
    expect(formatPercent(Number.NaN)).toBe("0.00%");
  });
});

describe("formatAmountWithCommas & parseFormattedAmount", () => {
  it("formats thousands with commas and caps integer digits when maxIntegerDigits is provided", () => {
    expect(formatAmountWithCommas("1000", 6)).toBe("1,000");
    expect(formatAmountWithCommas("666666", 6)).toBe("666,666");
    expect(formatAmountWithCommas("6666666", 6)).toBe("666,666");
    expect(formatAmountWithCommas("123456.789", 6)).toBe("123,456.78");
  });

  it("parses comma-formatted strings back into numbers", () => {
    expect(parseFormattedAmount("666,666")).toBe(666666);
    expect(parseFormattedAmount("1,234.50")).toBe(1234.5);
    expect(Number.isNaN(parseFormattedAmount(""))).toBe(true);
  });
});

