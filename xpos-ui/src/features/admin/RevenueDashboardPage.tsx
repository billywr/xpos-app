import { useState, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useAppSelector } from "@/hooks/useAppSelector";
import { selectToken } from "@/store/selectors/authSelectors";
import { useAdminContextSelection } from "@/hooks/useAdminContextSelection";
import { fetchRevenueDashboard } from "@/api/revenueDashboard";
import { fetchMiscExpenses } from "@/api/miscExpenses";
import { fetchRecurringUtilities } from "@/api/recurringUtilities";
import { getApiErrorMessage } from "@/utils/apiError";
import { formatCurrency, formatPercent, formatAmount } from "@/utils/formatCurrency";
import { formatMonthYear } from "@/features/operator/UtilitiesTabPanel";
import { formatDate, getDateForDayOffset } from "@/utils/formatDate";
import { cn } from "@/utils/cn";
import {
  TrendingUp,
  DollarSign,
  Package,
  CircleDollarSign,
  AlertTriangle,
  CreditCard,
  Search,
  X,
  RotateCw,
  Loader2,
} from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { DateInput, CountBadge, DayStepperButton } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/contexts/ToastContext";

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toLocalDateStr(isoString: string): string {
  try {
    const d = new Date(isoString);
    return formatLocalDate(d);
  } catch {
    return isoString.slice(0, 10);
  }
}

function formatDateShort(isoDate: string): string {
  return formatDate(isoDate, "");
}

export function isPoliceExpense(exp: {
  category?: string | null;
  description?: string | null;
}): boolean {
  const cat = (exp.category || "").trim().toLowerCase();
  const desc = (exp.description || "").trim().toLowerCase();
  return (
    cat === "police" ||
    cat === "p" ||
    cat.startsWith("police") ||
    desc === "police" ||
    desc === "p" ||
    desc === "p." ||
    desc.startsWith("police") ||
    desc.startsWith("p ") ||
    desc.startsWith("p-") ||
    desc.startsWith("p/") ||
    desc.includes("police")
  );
}

type PresetRange =
  | "today"
  | "thisWeek"
  | "lastWeek"
  | "7days"
  | "thisMonth"
  | "lastMonth"
  | "30days"
  | "thisYear"
  | "lastYear"
  | "custom";

function getRangeDates(
  preset: PresetRange,
  dayOffset: number = 0
): { start: string; end: string } {
  const now = new Date();
  const today = formatLocalDate(now);
  if (preset === "today") {
    const targetDay = formatLocalDate(getDateForDayOffset(dayOffset, now));
    return { start: targetDay, end: targetDay };
  }

  const dayOfWeek = now.getDay();
  const diffToMonday = (dayOfWeek + 6) % 7;
  const thisWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);

  if (preset === "thisWeek") {
    return { start: formatLocalDate(thisWeekStart), end: today };
  }
  if (preset === "lastWeek") {
    const lastWeekStart = new Date(thisWeekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);
    const lastWeekEnd = new Date(thisWeekStart);
    lastWeekEnd.setDate(lastWeekEnd.getDate() - 1);
    return { start: formatLocalDate(lastWeekStart), end: formatLocalDate(lastWeekEnd) };
  }
  if (preset === "7days") {
    const s = new Date(now);
    s.setDate(s.getDate() - 7);
    return { start: formatLocalDate(s), end: today };
  }
  if (preset === "thisMonth") {
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: formatLocalDate(s), end: today };
  }
  if (preset === "lastMonth") {
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start: formatLocalDate(lastMonthStart), end: formatLocalDate(lastMonthEnd) };
  }
  if (preset === "thisYear") {
    const s = new Date(now.getFullYear(), 0, 1);
    return { start: formatLocalDate(s), end: today };
  }
  if (preset === "lastYear") {
    const lastYearStart = new Date(now.getFullYear() - 1, 0, 1);
    const lastYearEnd = new Date(now.getFullYear() - 1, 11, 31);
    return { start: formatLocalDate(lastYearStart), end: formatLocalDate(lastYearEnd) };
  }
  // 30days default
  const s = new Date(now);
  s.setDate(s.getDate() - 30);
  return { start: formatLocalDate(s), end: today };
}

function AnimatedNumber({
  value,
  duration = 0.8,
}: {
  value: number;
  duration?: number;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = start + (end - start) * eased;
      setDisplay(current);
      if (progress < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }, [value, duration]);

  return <span>{formatCurrency(display)}</span>;
}

function AnimatedCount({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let start = 0;
    const end = value;
    const startTime = performance.now();
    const duration = 0.6;

    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (end - start) * eased);
      setDisplay(current);
      if (progress < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }, [value]);

  return <span>{display}</span>;
}

const cardVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.1, duration: 0.4 },
  }),
};

const chartVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.5, delay: 0.3 },
  },
};

export function RevenueDashboardPage() {
  const toast = useToast();
  const token = useAppSelector(selectToken);
  const [activePreset, setActivePreset] = useState<PresetRange>("today");
  const [todayOffset, setTodayOffset] = useState<number>(0);
  const initialDates = useMemo(() => getRangeDates("today"), []);
  const {
    selectedOrgId,
    setSelectedOrgId,
    selectedBranchId,
    setSelectedBranchId,
    orgs,
    branches,
    orgSelectOptions,
    branchSelectOptions,
  } = useAdminContextSelection();
  const [startDate, setStartDate] = useState(initialDates.start);
  const [endDate, setEndDate] = useState(initialDates.end);
  const [submittedRange, setSubmittedRange] = useState<{
    start: string;
    end: string;
  } | null>(() => ({
    start: initialDates.start,
    end: initialDates.end,
  }));

  // Expense breakdown modal & filter state
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expenseSearch, setExpenseSearch] = useState("");
  const [breakdownTab, setBreakdownTab] = useState<"ALL" | "EXPENSES" | "UTILITIES">("ALL");

  const {
    data: dashboard,
    isLoading,
    isFetching,
    isError,
    error,
    refetch: refetchDashboard,
  } = useQuery({
    queryKey: [
      "admin-revenue-dashboard",
      token,
      selectedOrgId,
      selectedBranchId,
      submittedRange?.start,
      submittedRange?.end,
    ],
    queryFn: () =>
      fetchRevenueDashboard(
        token,
        selectedOrgId,
        selectedBranchId,
        submittedRange!.start,
        submittedRange!.end
      ),
    enabled:
      Boolean(token) &&
      Boolean(selectedOrgId) &&
      Boolean(selectedBranchId) &&
      Boolean(submittedRange),
  });

  const {
    data: expensesData,
    isLoading: isExpensesLoading,
    refetch: refetchExpenses,
  } = useQuery({
    queryKey: [
      "admin-revenue-expenses",
      token,
      selectedOrgId,
      selectedBranchId,
      submittedRange?.start,
      submittedRange?.end,
    ],
    queryFn: () =>
      fetchMiscExpenses(token, selectedOrgId, selectedBranchId, {
        fromDate: submittedRange!.start,
        toDate: submittedRange!.end,
        size: 500,
      }),
    enabled:
      Boolean(token) &&
      Boolean(selectedOrgId) &&
      Boolean(selectedBranchId) &&
      Boolean(submittedRange),
  });

  const {
    data: utilitiesData,
    isLoading: isUtilitiesLoading,
    refetch: refetchUtilities,
  } = useQuery({
    queryKey: [
      "admin-revenue-utilities",
      token,
      selectedOrgId,
      selectedBranchId,
      submittedRange?.start,
      submittedRange?.end,
    ],
    queryFn: () =>
      fetchRecurringUtilities(token, selectedOrgId, selectedBranchId, {
        startDate: submittedRange!.start,
        endDate: submittedRange!.end,
        size: 200,
      }),
    enabled:
      Boolean(token) &&
      Boolean(selectedOrgId) &&
      Boolean(selectedBranchId) &&
      Boolean(submittedRange?.start) &&
      Boolean(submittedRange?.end),
  });



  useEffect(() => {
    if (
      selectedOrgId &&
      selectedBranchId &&
      startDate &&
      endDate &&
      !submittedRange
    ) {
      setSubmittedRange({ start: startDate, end: endDate });
    }
  }, [selectedOrgId, selectedBranchId, startDate, endDate, submittedRange]);

  const applyTodayOffset = (nextOffset: number) => {
    const clamped = Math.max(0, nextOffset);
    setActivePreset("today");
    setTodayOffset(clamped);
    const r = getRangeDates("today", clamped);
    setStartDate(r.start);
    setEndDate(r.end);
    if ((selectedOrgId && selectedBranchId) || submittedRange) {
      setSubmittedRange({ start: r.start, end: r.end });
    }
  };

  const handlePrevDay = () => {
    applyTodayOffset(activePreset === "today" ? todayOffset + 1 : 1);
  };

  const handleNextDay = () => {
    if (todayOffset <= 0) return;
    applyTodayOffset(todayOffset - 1);
  };

  const handleSelectToday = () => {
    applyTodayOffset(0);
  };

  const handleSelectPreset = (preset: PresetRange) => {
    setActivePreset(preset);
    setTodayOffset(0);
    if (preset !== "custom") {
      const r = getRangeDates(preset, 0);
      setStartDate(r.start);
      setEndDate(r.end);
      if ((selectedOrgId && selectedBranchId) || submittedRange) {
        setSubmittedRange({ start: r.start, end: r.end });
      }
    }
  };

  const handleStartDateChange = (newStart: string) => {
    setActivePreset("custom");
    setTodayOffset(0);
    if (endDate && newStart && newStart > endDate) {
      setStartDate(newStart);
      setEndDate(newStart);
      if (selectedOrgId && selectedBranchId) {
        setSubmittedRange({ start: newStart, end: newStart });
      }
      toast.error(
        "Start date cannot be after end date. End date automatically adjusted.",
        { title: "Date Adjusted" }
      );
      return;
    }
    setStartDate(newStart);
    if (selectedOrgId && selectedBranchId && newStart && endDate) {
      setSubmittedRange({ start: newStart, end: endDate });
    }
  };

  const handleEndDateChange = (newEnd: string) => {
    setActivePreset("custom");
    setTodayOffset(0);
    if (startDate && newEnd && newEnd < startDate) {
      setStartDate(newEnd);
      setEndDate(newEnd);
      if (selectedOrgId && selectedBranchId) {
        setSubmittedRange({ start: newEnd, end: newEnd });
      }
      toast.error(
        "End date cannot be before start date. Start date automatically adjusted.",
        { title: "Date Adjusted" }
      );
      return;
    }
    setEndDate(newEnd);
    if (selectedOrgId && selectedBranchId && startDate && newEnd) {
      setSubmittedRange({ start: startDate, end: newEnd });
    }
  };

  const handleRefresh = () => {
    if (selectedOrgId && selectedBranchId && startDate && endDate) {
      let finalStart = startDate;
      let finalEnd = endDate;
      if (finalEnd < finalStart) {
        finalStart = finalEnd;
        setStartDate(finalEnd);
      }
      setSubmittedRange({ start: finalStart, end: finalEnd });
      void refetchDashboard();
      void refetchExpenses();
      void refetchUtilities();
    }
  };

  const expenseTotal = useMemo(() => {
    const fromApi = Number(expensesData?.totalAmount ?? 0);
    const fromDash = Number(dashboard?.summary?.expenseTotal ?? 0);
    return fromApi > 0 ? fromApi : fromDash;
  }, [expensesData?.totalAmount, dashboard?.summary?.expenseTotal]);

  const utilitiesTotal = useMemo(() => {
    return Number(dashboard?.summary?.utilitiesTotal ?? 0);
  }, [dashboard?.summary?.utilitiesTotal]);

  const grossProfit = useMemo(() => {
    if (!dashboard?.summary) return 0;
    const { revenueTotal, cogsTotal } = dashboard.summary;
    return revenueTotal - cogsTotal;
  }, [dashboard]);

  const grossMargin = useMemo(() => {
    if (!dashboard?.summary || dashboard.summary.revenueTotal <= 0) return 0;
    return (grossProfit / dashboard.summary.revenueTotal) * 100;
  }, [dashboard, grossProfit]);

  const netProfit = useMemo(() => {
    if (!dashboard?.summary) return 0;
    const { revenueTotal, cogsTotal } = dashboard.summary;
    return revenueTotal - cogsTotal - expenseTotal - utilitiesTotal;
  }, [dashboard, expenseTotal, utilitiesTotal]);

  const netMargin = useMemo(() => {
    if (!dashboard?.summary || dashboard.summary.revenueTotal <= 0) return 0;
    return (netProfit / dashboard.summary.revenueTotal) * 100;
  }, [dashboard, netProfit]);

  const utilitiesList = useMemo(() => {
    return utilitiesData?.items ?? [];
  }, [utilitiesData?.items]);

  const expensesList = useMemo(() => {
    return expensesData?.content ?? [];
  }, [expensesData?.content]);

  const categorizedExpenses = useMemo(() => {
    let policeSum = 0;
    const policeItems: typeof expensesList = [];
    let dailyBillsSum = 0;
    const dailyBillsItems: typeof expensesList = [];

    for (const exp of expensesList) {
      const amt = Number(exp.amount || 0);
      if (isPoliceExpense(exp)) {
        policeSum += amt;
        policeItems.push(exp);
      } else {
        dailyBillsSum += amt;
        dailyBillsItems.push(exp);
      }
    }

    const items: Array<{
      id: string;
      name: string;
      amount: number;
      count: number;
      items: typeof expensesList;
    }> = [];

    if (policeItems.length > 0 || policeSum > 0) {
      items.push({
        id: "cat-police",
        name: "Police",
        amount: policeSum,
        count: policeItems.length,
        items: policeItems,
      });
    }

    if (dailyBillsItems.length > 0 || dailyBillsSum > 0) {
      items.push({
        id: "cat-daily-bills",
        name: "Daily Bills",
        amount: dailyBillsSum,
        count: dailyBillsItems.length,
        items: dailyBillsItems,
      });
    }

    return items;
  }, [expensesList]);

  const filteredCategorizedExpenses = useMemo(() => {
    if (breakdownTab === "UTILITIES") return [];
    let list = categorizedExpenses;
    if (expenseSearch.trim()) {
      const q = expenseSearch.toLowerCase().trim();
      list = list.filter(
        (cat) =>
          cat.name.toLowerCase().includes(q) ||
          cat.items.some(
            (e) =>
              e.description?.toLowerCase().includes(q) ||
              e.category?.toLowerCase().includes(q) ||
              e.incurredBy?.toLowerCase().includes(q)
          )
      );
    }
    return list;
  }, [categorizedExpenses, breakdownTab, expenseSearch]);

  const filteredUtilities = useMemo(() => {
    if (breakdownTab === "EXPENSES") return [];
    let list = utilitiesList;
    if (expenseSearch.trim()) {
      const q = expenseSearch.toLowerCase();
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.payee?.toLowerCase().includes(q) ||
          u.notes?.toLowerCase().includes(q) ||
          u.incurredBy?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [utilitiesList, breakdownTab, expenseSearch]);

  const dailyExpensesMap = useMemo(() => {
    const map: Record<string, number> = {};
    if (expensesData?.content) {
      for (const exp of expensesData.content) {
        if (!exp.createdAt || exp.amount == null) continue;
        const d = toLocalDateStr(exp.createdAt);
        map[d] = (map[d] ?? 0) + Number(exp.amount);
      }
    }
    return map;
  }, [expensesData?.content]);

  const chartData = useMemo(() => {
    return (dashboard?.trend ?? []).map((t) => {
      const fullDate = t.date;
      const apiExp = dailyExpensesMap[fullDate] ?? 0;
      const finalExp = (t.expenses && t.expenses > 0) ? t.expenses : apiExp;
      const util = t.utilities ?? 0;
      return {
        date: t.date.slice(5),
        revenue: t.revenue,
        tax: t.tax,
        cogs: t.cogs,
        expenses: finalExp,
        utilities: util,
        netProfit: t.netProfit ?? (t.revenue - t.cogs - finalExp - util),
        sales: t.saleCount,
      };
    });
  }, [dashboard?.trend, dailyExpensesMap]);

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
            <TrendingUp className="h-6 w-6 shrink-0 sm:h-7 sm:w-7 text-emerald-500" />
            Revenue &amp; P&amp;L
          </h1>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isLoading || isFetching}
            title="Refresh dashboard"
            aria-label="Refresh dashboard"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <RotateCw className={cn("h-4 w-4", (isLoading || isFetching) && "animate-spin")} />
          </button>
        </div>
      </div>

      {(orgs.length > 1 || branches.length > 1) && (
        <div className="mb-4 flex flex-wrap items-center gap-4">
          {orgs.length > 1 && (
            <div className="flex min-w-[12rem] flex-1 flex-col gap-1 sm:flex-initial">
              <label
                htmlFor="revenue-dash-org"
                className="text-xs font-semibold text-slate-500 dark:text-slate-400"
              >
                Organization
              </label>
              <SearchableSelect
                id="revenue-dash-org"
                options={orgSelectOptions}
                value={selectedOrgId}
                onChange={(next) => {
                  setSelectedOrgId(next);
                  setSelectedBranchId("");
                  setSubmittedRange(null);
                }}
                placeholder="Search organization…"
                className="min-w-[12rem]"
                controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
              />
            </div>
          )}
          {branches.length > 1 && (
            <div className="flex min-w-[12rem] flex-1 flex-col gap-1 sm:flex-initial">
              <label
                htmlFor="revenue-dash-branch"
                className="text-xs font-semibold text-slate-500 dark:text-slate-400"
              >
                Branch
              </label>
              <SearchableSelect
                id="revenue-dash-branch"
                options={branchSelectOptions}
                value={selectedBranchId}
                onChange={(next) => {
                  setSelectedBranchId(next);
                  setSubmittedRange(null);
                }}
                placeholder="Search branch…"
                className="min-w-[12rem]"
                controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
              />
            </div>
          )}
        </div>
      )}

      {/* Quick Range Presets */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Quick range:
        </span>
        {(
          [
            { key: "today", label: "Today" },
            { key: "thisWeek", label: "This Week" },
            { key: "lastWeek", label: "Last Week" },
            { key: "7days", label: "7 Days" },
            { key: "thisMonth", label: "This Month" },
            { key: "lastMonth", label: "Last Month" },
            { key: "30days", label: "30 Days" },
            { key: "thisYear", label: "This Year" },
            { key: "lastYear", label: "Last Year" },
            { key: "custom", label: "Custom" },
          ] as const
        ).map((p) => {
          if (p.key === "today") {
            return (
              <DayStepperButton
                key="today"
                dayOffset={todayOffset}
                selected={activePreset === "today"}
                onPrevDay={handlePrevDay}
                onNextDay={handleNextDay}
                onSelectToday={handleSelectToday}
              />
            );
          }
          const isSelected = activePreset === p.key;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => handleSelectPreset(p.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                isSelected
                  ? "bg-primary-600 text-white shadow-sm dark:bg-primary-500"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Custom Date Range Inputs - only shown when custom is active */}
      {activePreset === "custom" && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Start
            </label>
            <DateInput
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              End
            </label>
            <DateInput
              value={endDate}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
            />
          </div>
        </div>
      )}

      {!selectedOrgId || !selectedBranchId ? (
        <div className="rounded-xl border border-sky-200/70 bg-white/90 p-12 text-center text-slate-500 dark:border-slate-600 dark:bg-slate-800/90 dark:text-slate-400">
          Select organization and branch, then choose a date range and load the dashboard.
        </div>
      ) : !submittedRange ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
          Choose a date range and click &quot;Load dashboard&quot;.
        </div>
      ) : isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-400">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
          <p className="mt-4">Loading revenue data…</p>
        </div>
      ) : isError ? (
        <div
          className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
          role="alert"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <div>
              <p className="font-semibold">{getApiErrorMessage(error)}</p>
              <p className="mt-1 text-sm opacity-90">
                Please adjust your date range or selection above and click &quot;Load dashboard&quot; to try again.
              </p>
            </div>
          </div>
        </div>
      ) : dashboard ? (
        <motion.div
          initial="hidden"
          animate="visible"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 md:grid-cols-5 xl:gap-2.5">
            {/* 0. Revenue */}
            <motion.div
              variants={cardVariants}
              custom={0}
              className="min-w-0 overflow-hidden rounded-xl border border-slate-200/90 border-b-[3px] border-b-emerald-500 bg-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.08),0_2px_4px_-1px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_25px_-4px_rgba(0,0,0,0.12),0_4px_10px_-2px_rgba(0,0,0,0.08)] dark:border-slate-700/80 dark:border-b-emerald-500 dark:bg-slate-800 dark:shadow-[0_4px_16px_-2px_rgba(0,0,0,0.45),0_2px_6px_-1px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.55),0_6px_14px_-2px_rgba(0,0,0,0.4)]"
            >
              <div className="p-2.5 sm:p-3 xl:p-3.5">
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 min-w-0">
                  <DollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="text-xs xl:text-sm font-semibold truncate">Revenue</span>
                </div>
                <p className="mt-1 text-base sm:text-lg xl:text-xl font-bold tabular-nums text-slate-900 dark:text-white truncate">
                  <AnimatedNumber value={dashboard.summary.revenueTotal} />
                </p>
                <p className="mt-0.5 text-[10px] xl:text-xs text-slate-500 dark:text-slate-400 truncate">
                  Total gross · <AnimatedCount value={dashboard.summary.saleCount} /> sales
                </p>
              </div>
            </motion.div>

            {/* 1. Cost of goods */}
            <motion.div
              variants={cardVariants}
              custom={1}
              className="min-w-0 overflow-hidden rounded-xl border border-slate-200/90 border-b-[3px] border-b-rose-500 bg-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.08),0_2px_4px_-1px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_25px_-4px_rgba(0,0,0,0.12),0_4px_10px_-2px_rgba(0,0,0,0.08)] dark:border-slate-700/80 dark:border-b-rose-500 dark:bg-slate-800 dark:shadow-[0_4px_16px_-2px_rgba(0,0,0,0.45),0_2px_6px_-1px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.55),0_6px_14px_-2px_rgba(0,0,0,0.4)]"
            >
              <div className="p-2.5 sm:p-3 xl:p-3.5">
                <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 min-w-0">
                  <Package className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="text-xs xl:text-sm font-semibold truncate">Cost of goods</span>
                </div>
                <p className="mt-1 text-base sm:text-lg xl:text-xl font-bold tabular-nums text-slate-900 dark:text-white truncate">
                  <AnimatedNumber value={dashboard.summary.cogsTotal} />
                </p>
                <p className="mt-0.5 text-[10px] xl:text-xs text-slate-500 dark:text-slate-400 truncate">Direct product cost</p>
              </div>
            </motion.div>

            {/* 2. Profit (Before Expenses) */}
            <motion.div
              variants={cardVariants}
              custom={2}
              className="min-w-0 overflow-hidden rounded-xl border border-slate-200/90 border-b-[3px] border-b-teal-500 bg-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.08),0_2px_4px_-1px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_25px_-4px_rgba(0,0,0,0.12),0_4px_10px_-2px_rgba(0,0,0,0.08)] dark:border-slate-700/80 dark:border-b-teal-500 dark:bg-slate-800 dark:shadow-[0_4px_16px_-2px_rgba(0,0,0,0.45),0_2px_6px_-1px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.55),0_6px_14px_-2px_rgba(0,0,0,0.4)]"
            >
              <div className="p-2.5 sm:p-3 xl:p-3.5">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 text-teal-600 dark:text-teal-400 min-w-0 truncate">
                    <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    <span className="text-xs xl:text-sm font-semibold truncate">Profit</span>
                  </div>
                  <span className="rounded-full bg-teal-100 px-1.5 py-0.5 text-[10px] sm:text-xs font-semibold text-teal-700 dark:bg-teal-900/50 dark:text-teal-300 shrink-0">
                    {formatPercent(grossMargin, 2)}
                  </span>
                </div>
                <p className="mt-1 text-base sm:text-lg xl:text-xl font-bold tabular-nums text-slate-900 dark:text-white truncate">
                  <AnimatedNumber value={grossProfit} />
                </p>
                <p className="mt-0.5 text-[10px] xl:text-xs text-slate-500 dark:text-slate-400 truncate">Before expenses</p>
              </div>
            </motion.div>

            {/* 3. Combined Tot exp: Expenses + Utilities */}
            <motion.div
              variants={cardVariants}
              custom={3}
              onClick={() => setShowExpenseModal(true)}
              className="group relative cursor-pointer min-w-0 overflow-hidden rounded-xl border border-slate-200/90 border-b-[3px] border-b-amber-500 bg-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.08),0_2px_4px_-1px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-200 hover:-translate-y-1 hover:border-amber-400 hover:shadow-[0_10px_25px_-4px_rgba(0,0,0,0.12),0_4px_10px_-2px_rgba(0,0,0,0.08)] dark:border-slate-700/80 dark:border-b-amber-500 dark:bg-slate-800 dark:shadow-[0_4px_16px_-2px_rgba(0,0,0,0.45),0_2px_6px_-1px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:border-amber-400 dark:hover:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.55),0_6px_14px_-2px_rgba(0,0,0,0.4)]"
              title="Click to see breakdown of expenses for this period"
            >
              <div className="p-2.5 sm:p-3 xl:p-3.5">
                <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 min-w-0">
                  <CreditCard className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                  <span className="text-xs xl:text-sm font-semibold truncate">
                    Tot exp:{" "}
                    <span className="font-extrabold text-amber-700 dark:text-amber-300">
                      <AnimatedNumber value={expenseTotal + utilitiesTotal} />
                    </span>
                  </span>
                </div>
                <div className="mt-1 sm:mt-1.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-1 text-[10px] xl:text-xs">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Expense :</span>
                    <span className="text-[11px] sm:text-xs xl:text-sm font-bold tabular-nums text-slate-900 dark:text-white truncate">
                      <AnimatedNumber value={expenseTotal} />
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px] xl:text-xs">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Utilities :</span>
                    <span className="text-[11px] sm:text-xs xl:text-sm font-bold tabular-nums text-slate-900 dark:text-white truncate">
                      <AnimatedNumber value={utilitiesTotal} />
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* 4. Net profit */}
            <motion.div
              variants={cardVariants}
              custom={4}
              className={cn(
                "min-w-0 overflow-hidden rounded-xl border border-slate-200/90 border-b-[3px] bg-white shadow-[0_4px_12px_-2px_rgba(0,0,0,0.08),0_2px_4px_-1px_rgba(0,0,0,0.04),inset_0_1px_0_rgba(255,255,255,0.7)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_10px_25px_-4px_rgba(0,0,0,0.12),0_4px_10px_-2px_rgba(0,0,0,0.08)] dark:border-slate-700/80 dark:bg-slate-800 dark:shadow-[0_4px_16px_-2px_rgba(0,0,0,0.45),0_2px_6px_-1px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:shadow-[0_12px_28px_-4px_rgba(0,0,0,0.55),0_6px_14px_-2px_rgba(0,0,0,0.4)]",
                netProfit >= 0
                  ? "border-b-emerald-500 dark:border-b-emerald-500"
                  : "border-b-rose-500 dark:border-b-rose-500"
              )}
            >
              <div className="p-2.5 sm:p-3 xl:p-3.5">
                <div className="flex items-center justify-between gap-1">
                  <div
                    className={cn(
                      "flex items-center gap-1.5 min-w-0 truncate",
                      netProfit >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    )}
                  >
                    <CircleDollarSign className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                    <span className="text-xs xl:text-sm font-semibold truncate">Net profit</span>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] sm:text-xs font-semibold shrink-0",
                      netProfit >= 0
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                        : "bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300"
                    )}
                  >
                    {formatPercent(netMargin, 2)}
                  </span>
                </div>
                <p className="mt-1 text-base sm:text-lg xl:text-xl font-bold tabular-nums text-slate-900 dark:text-white truncate">
                  <AnimatedNumber value={netProfit} />
                </p>
                <p className="mt-0.5 text-[10px] xl:text-xs text-slate-500 dark:text-slate-400 truncate">
                  {utilitiesTotal > 0 ? "Profit - (Expenses + Utilities)" : "Profit - Expenses"}
                </p>
              </div>
            </motion.div>
          </div>

          <AnimatePresence>
            {chartData.length > 0 ? (
              <motion.div
                variants={chartVariants}
                className="grid gap-6 lg:grid-cols-2"
              >
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">
                    Revenue trend
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-600" />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `KSh ${v}`} />
                        <Tooltip
                          formatter={(v: number | undefined) =>
                            [v != null ? formatCurrency(v) : "—", "Revenue"]}
                          labelFormatter={(label) => `Date: ${label}`}
                        />
                        <Line
                          type="monotone"
                          dataKey="revenue"
                          stroke="rgb(16, 185, 129)"
                          strokeWidth={2}
                          dot={{ fill: "rgb(16, 185, 129)", r: 4 }}
                          activeDot={{ r: 6 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <h3 className="mb-4 font-semibold text-slate-800 dark:text-white">
                    Daily revenue
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-600" />
                        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `KSh ${v}`} />
                        <Tooltip
                          formatter={(v: number | undefined) =>
                            [v != null ? formatCurrency(v) : "—", "Revenue"]}
                          labelFormatter={(label) => `Date: ${label}`}
                        />
                        <Bar dataKey="revenue" fill="rgb(16, 185, 129)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              >
                No sales in this period. Charts will appear when there is revenue data.
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ) : null}

      {/* Expenses & Utilities Breakdown Modal */}
      <Modal
        open={showExpenseModal}
        onClose={() => {
          setShowExpenseModal(false);
          setExpenseSearch("");
          setBreakdownTab("ALL");
        }}
        title="Expenses & Utilities"
        maxWidth="max-w-3xl"
        scrollable
      >
        <div className="space-y-4">
          {/* Header summary context - single level */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
              <span className="text-slate-500 dark:text-slate-400">Period</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {submittedRange?.start === submittedRange?.end
                  ? formatDateShort(submittedRange?.start || "")
                  : `${formatDateShort(submittedRange?.start || "")} - ${formatDateShort(submittedRange?.end || "")}`}
              </span>
            </div>
            <div className="flex items-center gap-3 font-medium">
              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400">Exp</span>
                <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                  {formatAmount(expenseTotal)}
                </span>
              </div>
              <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400">Util</span>
                <span className="font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                  {formatAmount(utilitiesTotal)}
                </span>
              </div>
              <div className="h-3.5 w-px bg-slate-300 dark:bg-slate-700" />
              <div className="flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400">tot</span>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {formatAmount(expenseTotal + utilitiesTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Filter tabs and search bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBreakdownTab("ALL")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  breakdownTab === "ALL"
                    ? "bg-slate-800 text-white dark:bg-white dark:text-slate-900"
                    : "border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                )}
              >
                <span>All</span>
                <CountBadge
                  count={categorizedExpenses.length + utilitiesList.length}
                  variant="neutral"
                  active={breakdownTab === "ALL"}
                />
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab("EXPENSES")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  breakdownTab === "EXPENSES"
                    ? "bg-amber-600 text-white shadow-sm dark:bg-amber-500"
                    : "border border-amber-200 bg-amber-50/70 text-amber-900 hover:bg-amber-100 dark:border-amber-800/40 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-900/50"
                )}
              >
                <span>Expenses</span>
                <CountBadge
                  count={categorizedExpenses.length}
                  variant="amber"
                  active={breakdownTab === "EXPENSES"}
                />
              </button>
              <button
                type="button"
                onClick={() => setBreakdownTab("UTILITIES")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  breakdownTab === "UTILITIES"
                    ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-500"
                    : "border border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100 dark:border-indigo-800/40 dark:bg-indigo-950/30 dark:text-indigo-300 dark:hover:bg-indigo-900/50"
                )}
              >
                <span>Utilities</span>
                <CountBadge
                  count={utilitiesList.length}
                  variant="indigo"
                  active={breakdownTab === "UTILITIES"}
                />
              </button>
            </div>
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={expenseSearch}
                onChange={(e) => setExpenseSearch(e.target.value)}
                placeholder="Search expenses and utilities..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-9 pr-8 text-xs sm:text-sm text-slate-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {expenseSearch && (
                <button
                  type="button"
                  onClick={() => setExpenseSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {/* Combined Simple List */}
          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 dark:divide-slate-700 dark:border-slate-700">
            {isExpensesLoading || isUtilitiesLoading ? (
              <div className="flex flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin text-primary-500 mb-2" />
                <p className="text-xs">Loading breakdown...</p>
              </div>
            ) : filteredCategorizedExpenses.length === 0 && filteredUtilities.length === 0 ? (
              <div className="p-8 text-center text-slate-500 dark:text-slate-400">
                <CreditCard className="mx-auto mb-2 h-8 w-8 text-slate-400 opacity-60 dark:text-slate-500" />
                <p className="font-medium">No expenses or utilities found</p>
                <p className="mt-1 text-xs text-slate-400">
                  No records match the current filter and search criteria.
                </p>
              </div>
            ) : (
              <>
                {/* Categorized Expenses (Police and Daily Bills) */}
                {filteredCategorizedExpenses.map((cat) => (
                  <div
                    key={`exp-${cat.id}`}
                    className="flex items-center justify-between py-2.5 px-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-700/40 text-sm"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 pr-3 truncate">
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {cat.name}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        (E)
                      </span>
                    </div>
                    <span className="shrink-0 font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(cat.amount)}
                    </span>
                  </div>
                ))}

                {/* Recurring Utilities */}
                {filteredUtilities.map((util) => {
                  const hasPeriod = Boolean(util.effectiveFrom || util.effectiveTo);
                  return (
                    <div
                      key={`util-${util.id}`}
                      className="flex items-center justify-between py-2.5 px-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-700/40 text-sm"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 pr-3 truncate">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {util.name}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          (U)
                        </span>
                        {hasPeriod && (
                          <span className="shrink-0 text-[10px] text-slate-400 dark:text-slate-500">
                            {util.effectiveTo
                              ? `(${formatMonthYear(util.effectiveFrom)} – ${formatMonthYear(util.effectiveTo)})`
                              : `(From ${formatMonthYear(util.effectiveFrom)})`}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatCurrency(util.amount)}(M)
                      </span>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => {
                setShowExpenseModal(false);
                setExpenseSearch("");
                setBreakdownTab("ALL");
              }}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
