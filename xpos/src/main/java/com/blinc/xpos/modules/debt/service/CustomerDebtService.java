package com.blinc.xpos.modules.debt.service;

import com.blinc.xpos.modules.debt.domain.CustomerDebt;
import com.blinc.xpos.modules.debt.dto.CustomerDebtBulkSettleResult;
import com.blinc.xpos.modules.debt.dto.CustomerDebtRepaymentHistoryResult;
import java.time.Instant;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface CustomerDebtService {

  CustomerDebt create(
      UUID orgId,
      UUID branchId,
      UUID customerId,
      java.math.BigDecimal amount,
      java.time.LocalDate dueDate,
      String notes,
      UUID saleId,
      UUID terminalId,
      UUID shiftId,
      UUID createdByStaffUserId,
      Instant recordedAt,
      String issuedBy);

  CustomerDebt require(UUID orgId, UUID debtId);

  CustomerDebt update(UUID orgId, UUID debtId, DebtUpdateInput input, UUID updatedByStaffUserId);

  CustomerDebt cancel(UUID orgId, UUID debtId, UUID cancelledByStaffUserId);

  /**
   * Cancels all debts linked to a sale that have no repayments. Skips already cancelled/settled.
   * Throws if any linked debt has repayments (cannot auto-cancel).
   */
  void cancelDebtsForSale(UUID orgId, UUID saleId, UUID cancelledByStaffUserId);

  CustomerDebt settle(
      UUID orgId, UUID debtId, java.math.BigDecimal paymentAmount, UUID settledByStaffUserId);

  CustomerDebtBulkSettleResult settleCustomerDebts(
      UUID orgId,
      UUID branchId,
      UUID customerId,
      java.math.BigDecimal paymentAmount,
      UUID settledByStaffUserId);

  CustomerDebtBulkSettleResult settleCustomerDebtsByName(
      UUID orgId,
      UUID branchId,
      String customerName,
      java.math.BigDecimal paymentAmount,
      UUID settledByStaffUserId);

  Page<CustomerDebt> listByBranch(UUID orgId, UUID branchId, Pageable pageable);

  /**
   * List debts by branch, optionally filtered by status. When statuses is null or empty, returns
   * all statuses.
   */
  Page<CustomerDebt> listByBranch(
      UUID orgId,
      UUID branchId,
      java.util.List<com.blinc.xpos.common.constants.enums.CustomerDebtStatus> statuses,
      Pageable pageable);

  /**
   * List debts by branch, optionally filtered by status and date range. When statuses is null or
   * empty, returns all statuses. When fromDate/toDate are null, no date filtering is applied.
   */
  Page<CustomerDebt> listByBranch(
      UUID orgId,
      UUID branchId,
      java.util.List<com.blinc.xpos.common.constants.enums.CustomerDebtStatus> statuses,
      Instant fromInstant,
      Instant toInstant,
      Pageable pageable);

  Page<CustomerDebt> listByCustomer(UUID orgId, UUID customerId, Pageable pageable);

  /** Sum of outstanding (amount − settled) for OPEN and PARTIAL debts at this branch. */
  java.math.BigDecimal sumPendingOutstanding(UUID orgId, UUID branchId);

  /** List debts aggregated by group (customer, issuedBy, status, date). */
  java.util.List<com.blinc.xpos.modules.debt.dto.DebtGroupSummaryProjection> findGroupedDebts(
      UUID orgId,
      UUID branchId,
      String groupBy,
      java.util.List<com.blinc.xpos.common.constants.enums.CustomerDebtStatus> statuses,
      Instant fromInstant,
      Instant toInstant);

  /** Repayment history for a single debt, including daily totals and customer context. */
  CustomerDebtRepaymentHistoryResult getDebtRepaymentHistory(
      UUID orgId, UUID branchId, UUID debtId);

  /**
   * Repayment history for a branch, optionally filtered by customer name and/or date range
   * (inclusive [fromDate, toDate] in branch timezone).
   */
  CustomerDebtRepaymentHistoryResult getBranchRepaymentHistory(
      UUID orgId,
      UUID branchId,
      String customerName,
      java.time.LocalDate fromDate,
      java.time.LocalDate toDate);
}
