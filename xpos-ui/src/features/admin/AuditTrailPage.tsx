import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Download,
  FilterX,
  ShieldAlert,
  ShieldCheck,
  Clock,
  Globe,
  User,
  Cpu,
  Terminal,
  FileCode2,
} from "lucide-react";
import { useAppSelector } from "@/hooks/useAppSelector";
import { selectToken } from "@/store/selectors/authSelectors";
import { selectOrgId, selectBranchId } from "@/store/selectors/orgContextSelectors";
import { useToast } from "@/contexts/ToastContext";
import {
  fetchAuditLogs,
  fetchAuditSummary,
  fetchAuditLogDetail,
  fetchAuditSettings,
  downloadAuditLogsCsv,
  type AuditActorType,
  type AuditLogItem,
  type AuditLogQueryParams,
  type AuditOutcome,
} from "@/api/auditTrail";
import {
  Badge,
  Button,
  CountBadge,
  DateInput,
  Pagination,
  SlideOver,
  SlideOverFooter,
  SortableTableHead,
  StatChip,
  TableSearchInput,
  TableSkeleton,
} from "@/components/ui";
import {
  tableCard,
  tableHeadRow,
  tableHeadCell,
  tableBodyRow,
  tableBodyRowZebra,
  tableBodyCell,
  tableEmptyCell,
} from "@/components/ui/styles";
import { SearchableSelect } from "@/components/SearchableSelect";
import type { SortDirection } from "@/utils/tableSort";
import { cn } from "@/utils/cn";

const ACTION_OPTIONS = [
  "CREATE",
  "UPDATE",
  "DELETE",
  "READ",
  "APPROVE",
  "REJECT",
  "SETTLE",
  "OPEN",
  "CLOSE",
  "EXPORT",
  "LOGIN",
  "LOGIN_FAILED",
  "LOGOUT",
  "SESSION_EXPIRED",
  "ACCESS_DENIED",
  "ACCOUNT_ACTIVATED",
  "ACCOUNT_DEACTIVATED",
  "SETTING_CHANGE",
  "PERMISSION_CHANGE",
  "SYSTEM_JOB",
].map((v) => ({ value: v, label: v.replace(/_/g, " ") }));

const MODULE_OPTIONS = [
  "AUTH",
  "ORGANIZATION",
  "CATALOG",
  "INVENTORY",
  "SALES",
  "CASH",
  "DEBT",
  "PRICING",
  "COMPLIANCE",
  "FRAUD",
  "LEDGER",
  "MPESA",
  "REPORTING",
  "ASSISTANT",
  "AUDIT",
  "SETTINGS",
  "SYSTEM",
].map((v) => ({ value: v, label: v }));

const OUTCOME_OPTIONS: { value: AuditOutcome; label: string }[] = [
  { value: "SUCCESS", label: "Success" },
  { value: "FAILURE", label: "Failure" },
  { value: "DENIED", label: "Denied" },
  { value: "PARTIAL_SUCCESS", label: "Partial success" },
];

const ACTOR_TYPE_OPTIONS: { value: AuditActorType; label: string }[] = [
  { value: "USER", label: "User" },
  { value: "SYSTEM", label: "System" },
  { value: "SERVICE", label: "Service" },
];

function outcomeBadgeVariant(outcome: AuditOutcome) {
  switch (outcome) {
    case "SUCCESS":
      return "success" as const;
    case "FAILURE":
      return "danger" as const;
    case "DENIED":
      return "warning" as const;
    case "PARTIAL_SUCCESS":
      return "info" as const;
    default:
      return "neutral" as const;
  }
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function formatJsonValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "string") return val;
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

export function AuditTrailPage() {
  const token = useAppSelector(selectToken);
  const orgId = useAppSelector(selectOrgId);
  const branchId = useAppSelector(selectBranchId);
  const toast = useToast();

  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const [sortColumn, setSortColumn] = useState<string>("createdAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  const [search, setSearch] = useState("");
  const [action, setAction] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [outcome, setOutcome] = useState<AuditOutcome | "">("");
  const [actorType, setActorType] = useState<AuditActorType | "">("");
  const [ipAddress, setIpAddress] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const queryParams: AuditLogQueryParams = useMemo(() => {
    const fromIso = fromDate ? new Date(`${fromDate}T00:00:00.000Z`).toISOString() : undefined;
    const toIso = toDate ? new Date(`${toDate}T23:59:59.999Z`).toISOString() : undefined;
    return {
      branchId: branchId ?? undefined,
      search: search.trim() || undefined,
      action: action || undefined,
      module: moduleFilter || undefined,
      outcome: outcome || undefined,
      actorType: actorType || undefined,
      ipAddress: ipAddress.trim() || undefined,
      from: fromIso,
      to: toIso,
      page,
      size,
      sort: `${sortColumn},${sortDirection}`,
    };
  }, [
    branchId,
    search,
    action,
    moduleFilter,
    outcome,
    actorType,
    ipAddress,
    fromDate,
    toDate,
    page,
    size,
    sortColumn,
    sortDirection,
  ]);

  const settingsQuery = useQuery({
    queryKey: ["audit-settings", orgId],
    queryFn: () => fetchAuditSettings(token, orgId!),
    enabled: Boolean(orgId && token),
  });

  const logsQuery = useQuery({
    queryKey: ["audit-logs", orgId, queryParams],
    queryFn: () => fetchAuditLogs(token, orgId!, queryParams),
    enabled: Boolean(orgId && token),
    retry: false,
  });

  const summaryQuery = useQuery({
    queryKey: ["audit-summary", orgId, branchId, queryParams.from, queryParams.to],
    queryFn: () =>
      fetchAuditSummary(token, orgId!, {
        branchId: branchId ?? undefined,
        from: queryParams.from,
        to: queryParams.to,
      }),
    enabled: Boolean(orgId && token),
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ["audit-log-detail", orgId, selectedLogId],
    queryFn: () => fetchAuditLogDetail(token, orgId!, selectedLogId!),
    enabled: Boolean(orgId && token && selectedLogId),
    retry: false,
  });

  const handleSort = (col: string) => {
    if (sortColumn === col) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(col);
      setSortDirection("desc");
    }
    setPage(0);
  };

  const resetFilters = () => {
    setSearch("");
    setAction("");
    setModuleFilter("");
    setOutcome("");
    setActorType("");
    setIpAddress("");
    setFromDate("");
    setToDate("");
    setPage(0);
  };

  const handleExport = async () => {
    if (!orgId) return;
    setIsExporting(true);
    try {
      await downloadAuditLogsCsv(token, orgId, queryParams);
      toast.success("Audit trail exported to CSV");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export audit trail");
    } finally {
      setIsExporting(false);
    }
  };

  const permissions = settingsQuery.data?.currentUserPermissions ?? [];
  const canExport = permissions.length === 0 || permissions.includes("EXPORT_AUDIT_TRAIL");

  if (!orgId) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
        Select an organization to view the audit trail.
      </div>
    );
  }

  if (logsQuery.isError) {
    const err = logsQuery.error as { code?: string; message?: string; requestId?: string };
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-800/60 dark:bg-amber-950/30">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-amber-900 dark:text-amber-200">
              Audit trail unavailable
            </h2>
            <p className="text-sm text-amber-800 dark:text-amber-300">
              {err?.message ?? "You do not have permission to view audit logs or the feature is disabled."}
            </p>
            {err?.requestId && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Request ID: <code>{err.requestId}</code>
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const summary = summaryQuery.data;
  const rows = logsQuery.data?.content ?? [];
  const totalElements = logsQuery.data?.totalElements ?? 0;
  const detail: AuditLogItem | undefined = detailQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary-600 dark:text-primary-400" />
            <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
              Audit trail
            </h1>
            <CountBadge count={totalElements} variant="primary" />
          </div>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Enterprise security, compliance, and user activity log across all modules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canExport && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExport}
              disabled={isExporting || totalElements === 0}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" />
              {isExporting ? "Exporting…" : "Export CSV"}
            </Button>
          )}
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatChip
          label="Total audit events"
          value={summary ? summary.totalEvents.toLocaleString() : "—"}
          tone="neutral"
        />
        <StatChip
          label="Successful activities"
          value={summary ? summary.successCount.toLocaleString() : "—"}
          tone="sales"
        />
        <StatChip
          label="Failed activities"
          value={summary ? summary.failureCount.toLocaleString() : "—"}
          tone="debt"
        />
        <StatChip
          label="Denied operations"
          value={summary ? summary.deniedCount.toLocaleString() : "—"}
          tone="expense"
        />
        <StatChip
          label="Active users"
          value={summary ? summary.activeUsersCount.toLocaleString() : "—"}
          tone="neutral"
        />
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TableSearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(0);
            }}
            placeholder="Search user, resource, description, request ID…"
            onRefresh={() => {
              logsQuery.refetch();
              summaryQuery.refetch();
            }}
            isRefreshing={logsQuery.isFetching}
            className="sm:col-span-2"
          />

          <SearchableSelect
            value={action}
            onChange={(val) => {
              setAction(val);
              setPage(0);
            }}
            options={[{ value: "", label: "All actions" }, ...ACTION_OPTIONS]}
            placeholder="All actions"
            compact
          />

          <SearchableSelect
            value={moduleFilter}
            onChange={(val) => {
              setModuleFilter(val);
              setPage(0);
            }}
            options={[{ value: "", label: "All modules" }, ...MODULE_OPTIONS]}
            placeholder="All modules"
            compact
          />

          <SearchableSelect
            value={outcome}
            onChange={(val) => {
              setOutcome(val as AuditOutcome | "");
              setPage(0);
            }}
            options={[{ value: "", label: "All outcomes" }, ...OUTCOME_OPTIONS]}
            placeholder="All outcomes"
            compact
          />

          <SearchableSelect
            value={actorType}
            onChange={(val) => {
              setActorType(val as AuditActorType | "");
              setPage(0);
            }}
            options={[{ value: "", label: "All actor types" }, ...ACTOR_TYPE_OPTIONS]}
            placeholder="All actor types"
            compact
          />

          <div className="flex items-center gap-2">
            <DateInput
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(0);
              }}
              aria-label="From date"
              placeholder="From date"
              className="w-full"
            />
            <DateInput
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(0);
              }}
              aria-label="To date"
              placeholder="To date"
              className="w-full"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={ipAddress}
              onChange={(e) => {
                setIpAddress(e.target.value);
                setPage(0);
              }}
              placeholder="Filter by IP address…"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder-slate-400 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-700 dark:text-white dark:placeholder-slate-400"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              title="Clear filters"
              className="shrink-0 gap-1"
            >
              <FilterX className="h-4 w-4" />
              Clear
            </Button>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className={tableCard}>
        <Pagination
          page={page}
          size={size}
          totalElements={totalElements}
          onPageChange={setPage}
          onSizeChange={(s) => {
            setSize(s);
            setPage(0);
          }}
          position="top"
          storageKey="audit_trail_table"
          onRefresh={() => logsQuery.refetch()}
          isRefreshing={logsQuery.isFetching}
        />

        {logsQuery.isLoading ? (
          <table className="min-w-full">
            <tbody>
              <TableSkeleton rows={8} columns={8} />
            </tbody>
          </table>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-600">
              <thead>
                <tr className={tableHeadRow}>
                  <SortableTableHead
                    columnKey="createdAt"
                    label="Date & time"
                    sortColumn={sortColumn}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className={tableHeadCell}
                  />
                  <SortableTableHead
                    columnKey="actorDisplayName"
                    label="User"
                    sortColumn={sortColumn}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className={tableHeadCell}
                  />
                  <SortableTableHead
                    columnKey="action"
                    label="Action"
                    sortColumn={sortColumn}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className={tableHeadCell}
                  />
                  <SortableTableHead
                    columnKey="module"
                    label="Module"
                    sortColumn={sortColumn}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className={tableHeadCell}
                  />
                  <SortableTableHead
                    columnKey="entityType"
                    label="Resource"
                    sortColumn={sortColumn}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className={tableHeadCell}
                  />
                  <th scope="col" className={tableHeadCell}>
                    Description
                  </th>
                  <SortableTableHead
                    columnKey="outcome"
                    label="Outcome"
                    sortColumn={sortColumn}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    className={tableHeadCell}
                  />
                  <th scope="col" className={tableHeadCell}>
                    IP address
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-600">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className={tableEmptyCell}>
                      No audit events match the selected filters.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedLogId(row.id)}
                      className={cn(
                        idx % 2 === 1 ? tableBodyRowZebra : tableBodyRow,
                        "cursor-pointer transition-colors hover:bg-primary-50/50 dark:hover:bg-slate-700/60"
                      )}
                    >
                      <td className={cn(tableBodyCell, "whitespace-nowrap text-xs")}>
                        {formatDateTime(row.createdAt)}
                      </td>
                      <td className={tableBodyCell}>
                        <div className="flex items-center gap-1.5">
                          <span className="font-normal text-slate-600 dark:text-slate-300">
                            {row.actorDisplayName ?? "System"}
                          </span>
                          {row.actorType !== "USER" && (
                            <Badge variant="info">{row.actorType}</Badge>
                          )}
                        </div>
                      </td>
                      <td className={tableBodyCell}>
                        <Badge variant="neutral">{row.action.replace(/_/g, " ")}</Badge>
                      </td>
                      <td className={cn(tableBodyCell, "text-xs font-normal text-slate-600 dark:text-slate-400")}>
                        {row.module}
                      </td>
                      <td className={tableBodyCell}>
                        <div className="text-xs">
                          <div className="font-normal text-slate-600 dark:text-slate-300">
                            {row.resourceDisplayName ?? row.entityType}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">{row.entityType}</div>
                        </div>
                      </td>
                      <td className={cn(tableBodyCell, "max-w-xs truncate text-xs")}>
                        {row.description ?? "—"}
                      </td>
                      <td className={tableBodyCell}>
                        <Badge variant={outcomeBadgeVariant(row.outcome)}>
                          {row.outcome.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className={cn(tableBodyCell, "whitespace-nowrap font-mono text-xs")}>
                        {row.ipAddress ?? "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={page}
          size={size}
          totalElements={totalElements}
          onPageChange={setPage}
          onSizeChange={(s) => {
            setSize(s);
            setPage(0);
          }}
          position="bottom"
          storageKey="audit_trail_table"
        />
      </div>

      {/* Audit Event Details Drawer */}
      <SlideOver
        open={Boolean(selectedLogId)}
        onClose={() => setSelectedLogId(null)}
        title="Audit event details"
      >
        {detailQuery.isLoading ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading event details…
          </div>
        ) : detailQuery.isError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300">
            {(detailQuery.error as { message?: string })?.message ??
              "Failed to load audit event details."}
          </div>
        ) : detail ? (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-700/50">
              <div className="flex items-center gap-2">
                <Badge variant={outcomeBadgeVariant(detail.outcome)}>
                  {detail.outcome.replace(/_/g, " ")}
                </Badge>
                <Badge variant="neutral">{detail.action.replace(/_/g, " ")}</Badge>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {detail.module}
                </span>
              </div>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {detail.id}
              </span>
            </div>

            {detail.description && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Event summary
                </h3>
                <p className="mt-1 text-slate-900 dark:text-white">{detail.description}</p>
              </div>
            )}

            {detail.failureReason && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300">
                <span className="font-semibold">Failure reason: </span>
                {detail.failureReason}
              </div>
            )}

            {/* Attribution & Context Grid */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-2">
              <div className="flex items-start gap-2">
                {detail.actorType === "USER" ? (
                  <User className="mt-0.5 h-4 w-4 text-slate-400" />
                ) : (
                  <Cpu className="mt-0.5 h-4 w-4 text-slate-400" />
                )}
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Actor</div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    {detail.actorDisplayName ?? "System"} ({detail.actorType})
                  </div>
                  {detail.actorIamUserId && (
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      IAM: {detail.actorIamUserId}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 text-slate-400" />
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Timestamp</div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    {formatDateTime(detail.createdAt)}
                  </div>
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    UTC: {detail.createdAt}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Globe className="mt-0.5 h-4 w-4 text-slate-400" />
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Network & device</div>
                  <div className="font-mono text-xs text-slate-900 dark:text-white">
                    IP: {detail.ipAddress ?? "—"}
                  </div>
                  {detail.userAgent && (
                    <div className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {detail.userAgent}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Terminal className="mt-0.5 h-4 w-4 text-slate-400" />
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Correlation</div>
                  <div className="font-mono text-xs text-slate-900 dark:text-white">
                    Req: {detail.requestId ?? "—"}
                  </div>
                  {detail.sessionId && (
                    <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      Session: {detail.sessionId}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Field-by-field Before & After Diff */}
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Field changes
              </h3>
              {detail.changes && detail.changes.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                  <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
                    <thead className="bg-slate-50 dark:bg-slate-700">
                      <tr>
                        <th className="px-3 py-[3px] text-left font-medium text-slate-600 dark:text-slate-300">
                          Field
                        </th>
                        <th className="px-3 py-[3px] text-left font-medium text-slate-600 dark:text-slate-300">
                          Previous value
                        </th>
                        <th className="px-3 py-[3px] text-left font-medium text-slate-600 dark:text-slate-300">
                          New value
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                      {detail.changes.map((c) => (
                        <tr key={c.field} className="bg-white dark:bg-slate-800">
                          <td className="px-3 py-[3px] font-normal text-slate-600 dark:text-slate-400">
                            {c.label || c.field}
                          </td>
                          <td className="px-3 py-[3px]">
                            <span className="inline-block rounded bg-red-50 px-1.5 py-0.5 font-mono text-red-700 dark:bg-red-950/40 dark:text-red-300">
                              {formatJsonValue(c.previousValue)}
                            </span>
                          </td>
                          <td className="px-3 py-[3px]">
                            <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              {formatJsonValue(c.newValue)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No field-level differences recorded for this event.
                </p>
              )}
            </div>

            {/* Raw Before / After / Metadata JSON */}
            {(detail.beforeJson || detail.afterJson || detail.metadataJson) && (
              <details className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <FileCode2 className="h-4 w-4" />
                  Raw state snapshots & metadata
                </summary>
                <div className="mt-3 space-y-3 text-xs">
                  {detail.beforeJson && (
                    <div>
                      <div className="mb-1 font-semibold text-slate-500 dark:text-slate-400">
                        Before state
                      </div>
                      <pre className="overflow-x-auto rounded bg-slate-100 p-2 font-mono text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        {JSON.stringify(detail.beforeJson, null, 2)}
                      </pre>
                    </div>
                  )}
                  {detail.afterJson && (
                    <div>
                      <div className="mb-1 font-semibold text-slate-500 dark:text-slate-400">
                        After state
                      </div>
                      <pre className="overflow-x-auto rounded bg-slate-100 p-2 font-mono text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        {JSON.stringify(detail.afterJson, null, 2)}
                      </pre>
                    </div>
                  )}
                  {detail.metadataJson && (
                    <div>
                      <div className="mb-1 font-semibold text-slate-500 dark:text-slate-400">
                        Metadata
                      </div>
                      <pre className="overflow-x-auto rounded bg-slate-100 p-2 font-mono text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                        {JSON.stringify(detail.metadataJson, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </details>
            )}

            <SlideOverFooter>
              <Button variant="secondary" onClick={() => setSelectedLogId(null)} className="col-span-2">
                Close
              </Button>
            </SlideOverFooter>
          </div>
        ) : null}
      </SlideOver>
    </div>
  );
}
