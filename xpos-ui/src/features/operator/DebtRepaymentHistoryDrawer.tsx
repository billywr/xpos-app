import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calendar, ChevronDown, ChevronRight, FileDown, History, Loader2, User } from "lucide-react";
import {
  fetchBranchDebtRepayments,
  fetchDebtRepaymentHistory,
  type CustomerDebtDailyRepaymentDto,
  type CustomerDebtRepaymentResponse,
  type CustomerDebtResponse,
} from "@/api/debts";
import { CountBadge } from "@/components/ui";
import { SlideOver } from "@/components/ui/SlideOver";
import { downloadDebtRepaymentStatementPdf } from "@/utils/debtsPdf";
import { formatCurrency } from "@/utils/formatCurrency";
import { formatDate, formatDateTime } from "@/utils/formatDate";

interface RepaymentBatchGroup {
  paymentBatchId: string;
  paidAt: string;
  paidDate: string;
  settlementMode: string;
  recordedByName: string;
  totalPaidInBatch: number;
  customerTotalBefore: number;
  customerTotalAfter: number;
  items: CustomerDebtRepaymentResponse[];
}

interface DayRepaymentGroup {
  summary: CustomerDebtDailyRepaymentDto;
  batches: RepaymentBatchGroup[];
}

function groupRepaymentsByDayAndBatch(
  dailyTotals: CustomerDebtDailyRepaymentDto[],
  repayments: CustomerDebtRepaymentResponse[]
): DayRepaymentGroup[] {
  const byDate = new Map<string, Map<string, RepaymentBatchGroup>>();
  for (const r of repayments) {
    let dayMap = byDate.get(r.paidDate);
    if (!dayMap) {
      dayMap = new Map();
      byDate.set(r.paidDate, dayMap);
    }
    let batch = dayMap.get(r.paymentBatchId);
    if (!batch) {
      batch = {
        paymentBatchId: r.paymentBatchId,
        paidAt: r.paidAt,
        paidDate: r.paidDate,
        settlementMode: r.settlementMode,
        recordedByName: r.recordedByName,
        totalPaidInBatch: 0,
        customerTotalBefore: r.customerTotalBefore,
        customerTotalAfter: r.customerTotalAfter,
        items: [],
      };
      dayMap.set(r.paymentBatchId, batch);
    }
    batch.totalPaidInBatch += Number(r.paymentAmount ?? 0);
    batch.items.push(r);
  }

  return dailyTotals.map((summary) => {
    const dayMap = byDate.get(summary.date);
    const batches = dayMap ? Array.from(dayMap.values()) : [];
    return { summary, batches };
  });
}

export interface DebtRepaymentHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  token: string | null;
  orgId: string;
  branchId: string;
  branchName?: string | null;
  orgName?: string | null;
  customerName: string;
  initialDebt?: CustomerDebtResponse | null;
}

export function DebtRepaymentHistoryDrawer({
  open,
  onClose,
  token,
  orgId,
  branchId,
  branchName,
  orgName,
  customerName,
  initialDebt,
}: DebtRepaymentHistoryDrawerProps) {
  const [scope, setScope] = useState<"customer" | "debt">("customer");
  const [expandedBatchIds, setExpandedBatchIds] = useState<Record<string, boolean>>({});

  const effectiveScope = initialDebt ? scope : "customer";

  const { data: history, isLoading } = useQuery({
    queryKey: [
      "debt-repayment-history",
      token,
      orgId,
      branchId,
      effectiveScope,
      customerName,
      initialDebt?.id ?? null,
    ],
    queryFn: () =>
      effectiveScope === "debt" && initialDebt
        ? fetchDebtRepaymentHistory(token, orgId, branchId, initialDebt.id)
        : fetchBranchDebtRepayments(token, orgId, branchId, { customerName }),
    enabled: Boolean(open && token && orgId && branchId && (customerName || initialDebt?.id)),
  });

  const dayGroups = useMemo(
    () =>
      history
        ? groupRepaymentsByDayAndBatch(history.dailyTotals, history.repayments)
        : [],
    [history]
  );

  const toggleBatch = (batchId: string) => {
    setExpandedBatchIds((prev) => ({ ...prev, [batchId]: !prev[batchId] }));
  };

  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={
        effectiveScope === "debt"
          ? `Repayment history — ${customerName} (single debt)`
          : `Repayment history — ${customerName}`
      }
      maxWidth="w-full sm:max-w-2xl"
      headerAction={
        history ? (
          <button
            type="button"
            onClick={() =>
              downloadDebtRepaymentStatementPdf(history, { branchName, orgName })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
            title="Download repayment statement PDF"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>Statement PDF</span>
          </button>
        ) : null
      }
    >
      <div className="space-y-4">
        {initialDebt && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScope("customer")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                effectiveScope === "customer"
                  ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-900/30 dark:text-primary-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>All for customer</span>
            </button>
            <button
              type="button"
              onClick={() => setScope("debt")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                effectiveScope === "debt"
                  ? "border-primary-500 bg-primary-50 text-primary-700 dark:border-primary-400 dark:bg-primary-900/30 dark:text-primary-300"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>
                This debt only ({formatCurrency(initialDebt.amount)} · {formatDate(initialDebt.createdAt)})
              </span>
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-slate-500 dark:text-slate-400">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            <span className="text-sm">Loading repayment history…</span>
          </div>
        ) : !history ? null : (
          <>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-900/50">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Original total
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(history.totalOriginal)}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/30">
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  Total repaid
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatCurrency(history.totalRepaid)}
                </p>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50/70 p-3 dark:border-red-800/60 dark:bg-red-950/30">
                <p className="text-[11px] font-medium text-red-700 dark:text-red-400">
                  Current balance
                </p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-red-700 dark:text-red-300">
                  {formatCurrency(history.currentOutstanding)}
                </p>
              </div>
            </div>

            {history.untrackedLegacyRepaid > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
                Includes{" "}
                <span className="font-semibold tabular-nums">
                  {formatCurrency(history.untrackedLegacyRepaid)}
                </span>{" "}
                repaid before detailed repayment tracking was enabled.
              </div>
            )}

            {dayGroups.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 py-10 text-center dark:border-slate-700">
                <History className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-500" />
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  No detailed repayments recorded yet.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {dayGroups.map(({ summary, batches }) => (
                  <div
                    key={summary.date}
                    className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/80"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900/40">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white">
                          {formatDate(summary.date)}
                        </span>
                        <CountBadge count={summary.paymentCount} variant="neutral" size="sm" />
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        {summary.customerTotalBeforeFirstPayment != null &&
                          summary.customerTotalAfterLastPayment != null && (
                            <span className="tabular-nums text-slate-600 dark:text-slate-300">
                              Debt:{" "}
                              <span className="font-medium">
                                {formatCurrency(summary.customerTotalBeforeFirstPayment)}
                              </span>{" "}
                              &rarr;{" "}
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {formatCurrency(summary.customerTotalAfterLastPayment)}
                              </span>
                            </span>
                          )}
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold tabular-nums text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                          Repaid {formatCurrency(summary.totalRepaid)}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                      {batches.map((batch) => {
                        const isMulti = batch.items.length > 1;
                        const expanded = Boolean(expandedBatchIds[batch.paymentBatchId]);
                        const singleItem = batch.items[0];
                        return (
                          <div key={batch.paymentBatchId} className="px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {isMulti ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleBatch(batch.paymentBatchId)}
                                    className="rounded p-0.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
                                    aria-label="Toggle debt allocations"
                                  >
                                    {expanded ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronRight className="h-4 w-4" />
                                    )}
                                  </button>
                                ) : null}
                                <div>
                                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                                    {formatDateTime(batch.paidAt)}
                                    <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                                      by {batch.recordedByName}
                                    </span>
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {isMulti ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleBatch(batch.paymentBatchId)}
                                        className="inline-flex items-center gap-1 font-medium text-primary-600 hover:underline dark:text-primary-400"
                                      >
                                        <span>Lump-sum across</span>
                                        <CountBadge count={batch.items.length} variant="primary" size="sm" />
                                        <span>debts</span>
                                      </button>
                                    ) : (
                                      <span>
                                        Debt from {formatDate(singleItem.debtCreatedAt)} (
                                        {formatCurrency(singleItem.debtBalanceBefore)} &rarr;{" "}
                                        {formatCurrency(singleItem.debtBalanceAfter)})
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right">
                                <p className="text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  +{formatCurrency(batch.totalPaidInBatch)}
                                </p>
                                <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                  Total: {formatCurrency(batch.customerTotalBefore)} &rarr;{" "}
                                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {formatCurrency(batch.customerTotalAfter)}
                                  </span>
                                </p>
                              </div>
                            </div>

                            {isMulti && expanded && (
                              <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/40">
                                <table className="w-full text-left text-[11px]">
                                  <thead>
                                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700 dark:text-slate-400">
                                      <th className="px-2.5 py-[3px] font-medium">Debt date</th>
                                      <th className="px-2.5 py-[3px] font-medium">Before</th>
                                      <th className="px-2.5 py-[3px] font-medium">Paid</th>
                                      <th className="px-2.5 py-[3px] font-medium">After</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                                    {batch.items.map((item) => (
                                      <tr key={item.id}>
                                        <td className="px-2.5 py-[3px] font-normal text-slate-600 dark:text-slate-400">
                                          {formatDate(item.debtCreatedAt)}
                                        </td>
                                        <td className="px-2.5 py-[3px] font-normal tabular-nums text-slate-600 dark:text-slate-400">
                                          {formatCurrency(item.debtBalanceBefore)}
                                        </td>
                                        <td className="px-2.5 py-[3px] font-normal tabular-nums text-emerald-700 dark:text-emerald-400">
                                          {formatCurrency(item.paymentAmount)}
                                        </td>
                                        <td className="px-2.5 py-[3px] font-normal tabular-nums text-slate-600 dark:text-slate-400">
                                          {formatCurrency(item.debtBalanceAfter)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </SlideOver>
  );
}
