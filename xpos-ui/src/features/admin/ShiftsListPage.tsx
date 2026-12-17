import { useState, useEffect, useMemo } from "react";
import { usePageSizeState } from "@/hooks/usePageSizeState";
import { useQuery } from "@tanstack/react-query";
import { useAppSelector } from "@/hooks/useAppSelector";
import { selectToken } from "@/store/selectors/authSelectors";
import { fetchOrgs } from "@/api/orgs";
import { fetchBranches } from "@/api/branches";
import { fetchShifts } from "@/api/adminShifts";
import type { Org, Branch } from "@/types/org";
import { filterActiveOrgs, filterNonDeletedBranches } from "@/types/org";
import type { Shift } from "@/types/shift";
import { PageHeader } from "@/components/PageHeader";
import {
  Badge,
  Pagination,
  SortableTableHead,
  TableRowNumberHead,
  TableRowNumberCell,
  TableSearchInput,
  TableSkeleton,
  tableBodyRow,
  tableBodyRowZebra,
  tableStickyHeadCell,
  tableHeadCell,
  tableBodyCell,
  tableBodyCellNum,
  tableStickyFirstBody,
  tableEmptyCell,
} from "@/components/ui";
import { useQueryDisplay } from "@/hooks/useQueryDisplay";
import { useServerPaginatedTableSearch } from "@/hooks/useServerPaginatedTableSearch";
import { getApiErrorMessage, getApiErrorRequestId } from "@/utils/apiError";
import { formatAmount } from "@/utils/formatCurrency";
import { formatDateTime } from "@/utils/formatDate";
import { Wallet } from "lucide-react";
import { SearchableSelect } from "@/components/SearchableSelect";
import { useTableCustomization } from "@/contexts/TableCustomizationContext";
import {
  setStoredTablePageSize,
} from "@/utils/tablePaginationStorage";

const DEFAULT_PAGE_SIZE = 20;
const alignClass = (a: "left" | "center" | "right") =>
  a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left";
const MAX_PAGE_SIZE = 100;

export function ShiftsListPage() {
  const SHIFT_SORT = {
    openedAt: (row: Shift) => row.openedAt,
    closedAt: (row: Shift) => row.closedAt ?? "",
    status: (row: Shift) => row.status,
    openingFloatAmount: (row: Shift) => row.openingFloatAmount,
    closingCountedAmount: (row: Shift) => row.closingCountedAmount ?? Number.NEGATIVE_INFINITY,
    varianceAmount: (row: Shift) => row.varianceAmount ?? Number.NEGATIVE_INFINITY,
  };

  const token = useAppSelector(selectToken);
  const tableCustom = useTableCustomization("shifts");
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [page, setPage] = useState(0);
  const [size, setSize] = usePageSizeState("shifts", DEFAULT_PAGE_SIZE, [10, 20, 25, 50, 100]);

  const { data: orgsData } = useQuery({
    queryKey: ["admin-orgs", token],
    queryFn: () => fetchOrgs(token, { size: 200 }),
    enabled: Boolean(token),
  });

  const { data: branchesData } = useQuery({
    queryKey: ["admin-branches", token, selectedOrgId],
    queryFn: () => fetchBranches(token, selectedOrgId, { size: 200 }),
    enabled: Boolean(token) && Boolean(selectedOrgId),
  });

  const shiftsQuery = useQuery({
    queryKey: ["admin-shifts", token, selectedOrgId, selectedBranchId, page, size],
    queryFn: () =>
      fetchShifts(token, selectedOrgId, selectedBranchId, { page, size }),
    enabled: Boolean(token) && Boolean(selectedOrgId) && Boolean(selectedBranchId),
  });
  const { data: shiftsData, isError, error, refetch } = shiftsQuery;
  const { isInitialLoad, isRefreshing } = useQueryDisplay(shiftsQuery);

  const orgs = filterActiveOrgs(orgsData?.content ?? []);
  const branches = filterNonDeletedBranches(branchesData?.content ?? []);
  const shifts = shiftsData?.content ?? [];
  const {
    searchQuery,
    setSearchQuery,
    filteredRows: filteredShifts,
    totalElements,
    sortColumn,
    sortDirection,
    toggleSort,
  } = useServerPaginatedTableSearch({
    pageRows: shifts,
    serverTotalElements: shiftsData?.totalElements ?? 0,
    page,
    size,
    setPage,
    searchAllQueryKey: ["admin-shifts", token, selectedOrgId, selectedBranchId],
    searchAllQueryFn: (fetchSize) =>
      fetchShifts(token, selectedOrgId, selectedBranchId, { page: 0, size: fetchSize }),
    searchAllEnabled:
      Boolean(token) && Boolean(selectedOrgId) && Boolean(selectedBranchId),
    sortAccessors: SHIFT_SORT,
  });

  const showClosedCol = useMemo(
    () => filteredShifts.some((s: Shift) => !!s.closedAt),
    [filteredShifts]
  );
  const showCountedCol = useMemo(
    () => filteredShifts.some((s: Shift) => s.closingCountedAmount != null),
    [filteredShifts]
  );
  const showVarianceCol = useMemo(
    () => filteredShifts.some((s: Shift) => s.varianceAmount != null),
    [filteredShifts]
  );
  const shiftCols = tableCustom.visibleColumns.filter(
    (c) =>
      (c.key !== "closedAt" || showClosedCol) &&
      (c.key !== "closingCountedAmount" || showCountedCol) &&
      (c.key !== "varianceAmount" || showVarianceCol)
  );
  const visibleShiftsColCount =
    (tableCustom.showRowNumbers ? 1 : 0) + shiftCols.length;

  const handleSizeChange = (newSize: number) => {
    const clamped = Math.min(newSize, MAX_PAGE_SIZE);
    setSize(clamped);
    setStoredTablePageSize(clamped, "shifts");
    setPage(0);
  };

  const selectedBranch = branches.find((b: Branch) => b.id === selectedBranchId);

  useEffect(() => {
    if (!selectedOrgId && orgs.length > 0) {
      setSelectedOrgId(orgs[0].id);
    }
  }, [orgs, selectedOrgId]);

  useEffect(() => {
    if (selectedOrgId && !selectedBranchId && branches.length > 0) {
      setSelectedBranchId(branches[0].id);
    }
  }, [selectedOrgId, branches, selectedBranchId]);

  const orgSelectOptions = useMemo(
    () => [
      { value: "", label: "Select organization…" },
      ...orgs.map((org: Org) => ({ value: org.id, label: org.name })),
    ],
    [orgs]
  );

  const branchSelectOptions = useMemo(
    () => [
      { value: "", label: "Select branch…" },
      ...branches.map((branch: Branch) => ({
        value: branch.id,
        label: branch.name,
      })),
    ],
    [branches]
  );

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <PageHeader
        title="Shifts"
        subtitle="View shift history by branch. Select org and branch to list shifts."
        icon={Wallet}
        fallbackTo="/admin"
      />

      {(orgs.length > 1 || branches.length > 1) && (
        <div className="mb-4 flex flex-wrap items-end gap-4">
          {orgs.length > 1 && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="shifts-org-select"
                className="text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Organization
              </label>
              <SearchableSelect
                id="shifts-org-select"
                options={orgSelectOptions}
                value={selectedOrgId}
                onChange={(next) => {
                  setSelectedOrgId(next);
                  setSelectedBranchId("");
                  setPage(0);
                }}
                placeholder="Search organization…"
                className="w-full sm:w-56"
                controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
              />
            </div>
          )}
          {branches.length > 1 && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="shifts-branch-select"
                className="text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Branch
              </label>
              <SearchableSelect
                id="shifts-branch-select"
                options={branchSelectOptions}
                value={selectedBranchId}
                onChange={(next) => {
                  setSelectedBranchId(next);
                  setPage(0);
                }}
                placeholder="Search branch…"
                className="w-full sm:w-56"
                controlClassName="focus-within:border-primary-500 focus-within:ring-1 focus-within:ring-primary-500"
              />
            </div>
          )}
        </div>
      )}

      {!selectedOrgId || !selectedBranchId ? (
        <div className="rounded-xl border border-sky-200/70 bg-white/90 p-8 text-center text-slate-500 dark:border-slate-600 dark:bg-slate-800/90 dark:text-slate-400">
          Select an organization and branch to view shifts.
        </div>
      ) : (
        <>
          {isError && (
            <div
              className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200"
              role="alert"
            >
              <p>{getApiErrorMessage(error)}</p>
              {getApiErrorRequestId(error) && (
                <p className="mt-2 text-sm opacity-90">
                  Reference:{" "}
                  <code className="rounded bg-red-100 px-1 dark:bg-red-900/50">
                    {getApiErrorRequestId(error)}
                  </code>
                </p>
              )}
            </div>
          )}
          <TableSearchInput value={searchQuery} onChange={setSearchQuery} placeholder="Search shifts…" className="mb-4" />
          <p className="mb-1 text-center text-[11px] text-slate-400 sm:hidden dark:text-slate-500">← swipe table to see all columns →</p>
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <div className="relative min-h-0 flex-1 overflow-auto">
              <div className="pointer-events-none absolute right-0 top-0 z-20 h-full w-6 bg-gradient-to-l from-white/80 to-transparent sm:hidden dark:from-slate-800/80" />
              <table className="w-full divide-y divide-slate-200 dark:divide-slate-700" style={{ minWidth: "720px" }}>
                <thead className="bg-slate-50 dark:bg-slate-700">
                  <tr>
                    {tableCustom.showRowNumbers && (
                      <TableRowNumberHead className={tableCustom.densityStyles.th} />
                    )}
                    {shiftCols.map((col) => (
                      <SortableTableHead
                        key={col.key}
                        columnKey={col.key}
                        label={col.label}
                        align={col.align}
                        sortColumn={sortColumn}
                        sortDirection={sortDirection}
                        onSort={toggleSort}
                        sortable={col.sortable}
                        className={`${col.key === "openedAt" ? tableStickyHeadCell : ""} ${tableHeadCell} ${tableCustom.densityStyles.th}`}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {isInitialLoad ? (
                    <TableSkeleton columns={visibleShiftsColCount} />
                  ) : filteredShifts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={visibleShiftsColCount}
                        className={tableEmptyCell}
                      >
                        {shifts.length === 0 ? `No shifts for ${selectedBranch?.name ?? "this branch"}.` : "No results match your search."}
                      </td>
                    </tr>
                  ) : (
                    filteredShifts.map((shift: Shift, index) => (
                      <tr
                        key={shift.id}
                        className={`${tableBodyRow} ${tableCustom.zebraStriping && index % 2 === 1 ? tableBodyRowZebra : ""}`}
                      >
                    {tableCustom.showRowNumbers && (
                      <TableRowNumberCell page={page} pageSize={size} indexInPage={index} className={tableCustom.densityStyles.td} />
                    )}
                        {shiftCols.map((col) => {
                          const td = `${tableCustom.densityStyles.td} ${alignClass(col.align)}`;
                          switch (col.key) {
                          case "openedAt":
                            return (
                              <td key={col.key} className={`${tableStickyFirstBody} ${td}`}>
                                {formatDateTime(shift.openedAt)}
                              </td>
                            );
                          case "closedAt":
                            return (
                              <td key={col.key} className={`${tableBodyCell} ${td}`}>
                                {formatDateTime(shift.closedAt)}
                              </td>
                            );
                          case "status":
                            return (
                              <td key={col.key} className={`${tableBodyCell} ${td}`}>
                                <Badge status={shift.status}>{shift.status}</Badge>
                              </td>
                            );
                          case "openingFloatAmount":
                            return (
                              <td key={col.key} className={`${tableBodyCellNum} ${td}`}>
                                {formatAmount(shift.openingFloatAmount)}
                              </td>
                            );
                          case "closingCountedAmount":
                            return (
                              <td key={col.key} className={`${tableBodyCellNum} ${td}`}>
                                {shift.closingCountedAmount != null
                                  ? formatAmount(shift.closingCountedAmount)
                                  : "—"}
                              </td>
                            );
                          case "varianceAmount":
                            return (
                              <td key={col.key} className={`${tableBodyCellNum} ${td}`}>
                                {shift.varianceAmount != null
                                  ? formatAmount(shift.varianceAmount)
                                  : "—"}
                              </td>
                            );
                          default:
                            return <td key={col.key} className={`${tableBodyCell} ${td}`} />;
                        }
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalElements > 0 && (
              <Pagination
                page={page}
                size={size}
                totalElements={totalElements}
                onPageChange={setPage}
                onSizeChange={handleSizeChange}
                storageKey="shifts"
                sizeOptions={[10, 20, 25, 50, 100]}
                onRefresh={() => void refetch()}
                isRefreshing={isRefreshing}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
