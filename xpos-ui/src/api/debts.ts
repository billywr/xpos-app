import { apiFetch } from "@/api/client";
import type { PageResponse } from "@/types/api";

export interface CustomerDebtResponse {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  saleId: string | null;
  amount: number;
  amountSettled: number;
  outstanding: number;
  currency: string;
  dueDate: string | null;
  status: string;
  notes: string | null;
  issuedBy: string | null;
  createdByStaffUserId: string;
  createdAt: string;
}

export interface DebtPendingTotalResponse {
  totalPending: number;
}

export async function fetchDebtPendingTotal(
  token: string | null,
  orgId: string,
  branchId: string
): Promise<DebtPendingTotalResponse> {
  return apiFetch<DebtPendingTotalResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/pending-total`,
    { token }
  );
}

export interface CustomerDebtCreateRequest {
  customerId: string;
  amount: number;
  dueDate?: string;
  notes?: string;
  issuedBy?: string;
  /** ISO 8601 instant. Set to backdate when recording an old debt. */
  createdAt?: string;
}

export interface CustomerDebtUpdateRequest {
  /** Reassign debt to another customer (same org). Rare; omit for normal edits. */
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  amount?: number;
  outstanding?: number;
  dueDate?: string;
  notes?: string;
  issuedBy?: string;
}

export async function fetchDebts(
  token: string | null,
  orgId: string,
  branchId: string,
  params?: {
    page?: number;
    size?: number;
    sort?: string;
    /** Single status or multiple (e.g. OPEN + PARTIAL for "still owed"). */
    status?: string | readonly string[];
    fromDate?: string;
    toDate?: string;
  }
): Promise<PageResponse<CustomerDebtResponse>> {
  const search = new URLSearchParams();
  const p = params ?? {};
  if (p.page !== undefined) search.set("page", String(p.page));
  if (p.size !== undefined) search.set("size", String(p.size));
  search.set("sort", p.sort ?? "createdAt,desc");
  if (p.fromDate) search.set("fromDate", p.fromDate);
  if (p.toDate) search.set("toDate", p.toDate);
  if (p.status !== undefined && p.status !== "") {
    const list = Array.isArray(p.status) ? p.status : [p.status];
    for (const s of list) {
      if (s !== "") {
        search.append("status", s);
      }
    }
  }
  const query = search.toString();
  return apiFetch<PageResponse<CustomerDebtResponse>>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts${query ? `?${query}` : ""}`,
    { token }
  );
}

export async function createDebt(
  token: string | null,
  orgId: string,
  branchId: string,
  body: CustomerDebtCreateRequest
): Promise<CustomerDebtResponse> {
  return apiFetch<CustomerDebtResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts`,
    { token, body, method: "POST" }
  );
}

export async function updateDebt(
  token: string | null,
  orgId: string,
  branchId: string,
  debtId: string,
  body: CustomerDebtUpdateRequest
): Promise<CustomerDebtResponse> {
  return apiFetch<CustomerDebtResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/${debtId}`,
    { token, body, method: "PATCH" }
  );
}

export async function settleDebt(
  token: string | null,
  orgId: string,
  branchId: string,
  debtId: string,
  paymentAmount: number
): Promise<CustomerDebtResponse> {
  return apiFetch<CustomerDebtResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/${debtId}/settle`,
    { token, body: { paymentAmount }, method: "POST" }
  );
}

export interface DebtBulkSettleAllocationLine {
  debtId: string;
  appliedAmount: number;
  outstandingBefore: number;
  outstandingAfter: number;
  status: string;
}

export interface DebtBulkSettleResponse {
  paymentAmount: number;
  totalApplied: number;
  unallocated: number;
  allocations: DebtBulkSettleAllocationLine[];
}

export async function settleCustomerDebtsBulk(
  token: string | null,
  orgId: string,
  branchId: string,
  customerId: string,
  paymentAmount: number
): Promise<DebtBulkSettleResponse> {
  return apiFetch<DebtBulkSettleResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/customers/${customerId}/debts/settle-bulk`,
    { token, body: { paymentAmount }, method: "POST" }
  );
}

export async function settleCustomerDebtsBulkByName(
  token: string | null,
  orgId: string,
  branchId: string,
  customerName: string,
  paymentAmount: number
): Promise<DebtBulkSettleResponse> {
  return apiFetch<DebtBulkSettleResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/settle-bulk-by-name`,
    { token, body: { customerName, paymentAmount }, method: "POST" }
  );
}

export async function cancelDebt(
  token: string | null,
  orgId: string,
  branchId: string,
  debtId: string
): Promise<CustomerDebtResponse> {
  return apiFetch<CustomerDebtResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/${debtId}/cancel`,
    { token, method: "POST" }
  );
}

export interface CustomerDebtGroupSummaryResponse {
  groupKey: string;
  groupLabel: string;
  count: number;
  totalAmount: number;
  totalAmountSettled: number;
  totalOutstanding: number;
  customerPhone?: string | null;
}

export async function fetchGroupedDebts(
  token: string | null,
  orgId: string,
  branchId: string,
  params: {
    groupBy: string;
    status?: string | readonly string[];
    fromDate?: string;
    toDate?: string;
  }
): Promise<CustomerDebtGroupSummaryResponse[]> {
  const search = new URLSearchParams();
  search.set("groupBy", params.groupBy);
  if (params.status !== undefined && params.status !== "") {
    const list = typeof params.status === "string" ? [params.status] : params.status;
    for (const s of list) {
      if (s) search.append("status", s);
    }
  }
  if (params.fromDate) search.set("fromDate", params.fromDate);
  if (params.toDate) search.set("toDate", params.toDate);
  const qs = search.toString();
  return apiFetch<CustomerDebtGroupSummaryResponse[]>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/grouped${qs ? `?${qs}` : ""}`,
    { token }
  );
}

export interface CustomerDebtRepaymentResponse {
  id: string;
  paymentBatchId: string;
  debtId: string;
  customerId: string;
  customerName: string;
  customerPhone: string | null;
  settlementMode: string;
  paymentAmount: number;
  debtOriginalAmount: number;
  debtBalanceBefore: number;
  debtBalanceAfter: number;
  customerTotalBefore: number;
  customerTotalAfter: number;
  currency: string;
  paidAt: string;
  paidDate: string;
  recordedByStaffUserId: string;
  recordedByName: string;
  debtCreatedAt: string;
  debtNotes: string | null;
  notes: string | null;
}

export interface CustomerDebtDailyRepaymentDto {
  date: string;
  totalRepaid: number;
  paymentCount: number;
  customerTotalBeforeFirstPayment: number | null;
  customerTotalAfterLastPayment: number | null;
}

export interface CustomerDebtRepaymentHistoryResponse {
  branchId: string;
  customerName: string | null;
  customerPhone: string | null;
  debtId: string | null;
  totalOriginal: number;
  totalRepaid: number;
  currentOutstanding: number;
  trackedRepaid: number;
  untrackedLegacyRepaid: number;
  dailyTotals: CustomerDebtDailyRepaymentDto[];
  repayments: CustomerDebtRepaymentResponse[];
}

export async function fetchDebtRepaymentHistory(
  token: string | null,
  orgId: string,
  branchId: string,
  debtId: string
): Promise<CustomerDebtRepaymentHistoryResponse> {
  return apiFetch<CustomerDebtRepaymentHistoryResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/${debtId}/repayments`,
    { token }
  );
}

export async function fetchBranchDebtRepayments(
  token: string | null,
  orgId: string,
  branchId: string,
  params?: {
    customerName?: string;
    fromDate?: string;
    toDate?: string;
  }
): Promise<CustomerDebtRepaymentHistoryResponse> {
  const search = new URLSearchParams();
  if (params?.customerName?.trim()) search.set("customerName", params.customerName.trim());
  if (params?.fromDate) search.set("fromDate", params.fromDate);
  if (params?.toDate) search.set("toDate", params.toDate);
  const qs = search.toString();
  return apiFetch<CustomerDebtRepaymentHistoryResponse>(
    `/api/v1/operator/orgs/${orgId}/branches/${branchId}/debts/repayments${qs ? `?${qs}` : ""}`,
    { token }
  );
}
