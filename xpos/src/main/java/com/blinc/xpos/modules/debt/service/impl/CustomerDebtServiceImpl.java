package com.blinc.xpos.modules.debt.service.impl;

import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.common.constants.enums.CustomerDebtStatus;
import com.blinc.xpos.common.error.BadRequestException;
import com.blinc.xpos.common.error.NotFoundException;
import com.blinc.xpos.modules.cash.domain.Shift;
import com.blinc.xpos.modules.cash.service.ShiftService;
import com.blinc.xpos.modules.debt.domain.CustomerDebt;
import com.blinc.xpos.modules.debt.domain.CustomerDebtRepayment;
import com.blinc.xpos.modules.debt.dto.CustomerDebtBulkSettleAllocation;
import com.blinc.xpos.modules.debt.dto.CustomerDebtBulkSettleResult;
import com.blinc.xpos.modules.debt.dto.CustomerDebtDailyRepaymentSummary;
import com.blinc.xpos.modules.debt.dto.CustomerDebtRepaymentHistoryResult;
import com.blinc.xpos.modules.debt.repository.CustomerDebtRepaymentRepository;
import com.blinc.xpos.modules.debt.repository.CustomerDebtRepository;
import com.blinc.xpos.modules.debt.service.CustomerDebtService;
import com.blinc.xpos.modules.debt.service.DebtUpdateInput;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Customer;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.domain.Terminal;
import com.blinc.xpos.modules.organization.service.BranchService;
import com.blinc.xpos.modules.organization.service.CustomerService;
import com.blinc.xpos.modules.organization.service.StaffUserService;
import com.blinc.xpos.modules.organization.service.TerminalService;
import com.blinc.xpos.modules.sales.domain.Sale;
import com.blinc.xpos.modules.sales.service.SaleService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CustomerDebtServiceImpl implements CustomerDebtService {

  private static final String DEFAULT_CURRENCY = "KES";
  private static final ZoneId DEFAULT_ZONE = ZoneId.of("Africa/Nairobi");

  private final CustomerDebtRepository customerDebtRepository;
  private final CustomerDebtRepaymentRepository repaymentRepository;
  private final CustomerService customerService;
  private final BranchService branchService;
  private final StaffUserService staffUserService;
  private final ShiftService shiftService;
  private final TerminalService terminalService;
  private final SaleService saleService;
  private final EnterpriseAuditService auditService;
  private final Clock clock;

  @SuppressWarnings("checkstyle:ParameterNumber")
  public CustomerDebtServiceImpl(
      CustomerDebtRepository customerDebtRepository,
      CustomerDebtRepaymentRepository repaymentRepository,
      CustomerService customerService,
      BranchService branchService,
      StaffUserService staffUserService,
      ShiftService shiftService,
      TerminalService terminalService,
      SaleService saleService,
      EnterpriseAuditService auditService,
      Clock clock) {
    this.customerDebtRepository =
        Objects.requireNonNull(customerDebtRepository, "customerDebtRepository");
    this.repaymentRepository = Objects.requireNonNull(repaymentRepository, "repaymentRepository");
    this.customerService = Objects.requireNonNull(customerService, "customerService");
    this.branchService = Objects.requireNonNull(branchService, "branchService");
    this.staffUserService = Objects.requireNonNull(staffUserService, "staffUserService");
    this.shiftService = Objects.requireNonNull(shiftService, "shiftService");
    this.terminalService = Objects.requireNonNull(terminalService, "terminalService");
    this.saleService = Objects.requireNonNull(saleService, "saleService");
    this.auditService = Objects.requireNonNull(auditService, "auditService");
    this.clock = Objects.requireNonNull(clock, "clock");
  }

  @Override
  @Transactional
  public CustomerDebt create(
      UUID orgId,
      UUID branchId,
      UUID customerId,
      BigDecimal amount,
      LocalDate dueDate,
      String notes,
      UUID saleId,
      UUID terminalId,
      UUID shiftId,
      UUID createdByStaffUserId,
      Instant recordedAt,
      String issuedBy) {
    branchService.require(orgId, branchId);
    Customer customer = customerService.require(orgId, customerId);
    var createdBy = staffUserService.require(orgId, createdByStaffUserId);

    Instant now = Instant.now(clock);
    Instant effectiveCreatedAt = now;
    if (recordedAt != null) {
      if (recordedAt.isAfter(now)) {
        throw new BadRequestException(
            "RECORDED_AT_IN_FUTURE", "Date recorded cannot be in the future.");
      }
      effectiveCreatedAt = recordedAt;
    }

    CustomerDebt debt = new CustomerDebt();
    debt.setOrg(customer.getOrg());
    debt.setBranch(branchService.require(orgId, branchId));
    debt.setCustomer(customer);
    debt.setAmount(amount != null ? amount : BigDecimal.ZERO);
    debt.setAmountSettled(BigDecimal.ZERO);
    debt.setCurrency(DEFAULT_CURRENCY);
    debt.setDueDate(dueDate);
    debt.setStatus(CustomerDebtStatus.OPEN);
    debt.setNotes(notes != null ? notes.trim() : null);
    debt.setIssuedBy(normalizeIssuedBy(issuedBy));
    debt.setCreatedBy(createdBy);
    debt.setCreatedAt(effectiveCreatedAt);

    if (saleId != null) {
      Sale sale =
          saleService
              .getByIdAndOrg(orgId, saleId)
              .orElseThrow(() -> new NotFoundException("SALE_NOT_FOUND", "Sale not found"));
      if (!sale.getBranch().getId().equals(branchId)) {
        throw new NotFoundException("SALE_NOT_FOUND", "Sale does not belong to this branch");
      }
      debt.setSale(sale);
    }

    if (terminalId != null) {
      Terminal terminal = terminalService.require(orgId, terminalId);
      if (!terminal.getBranch().getId().equals(branchId)) {
        throw new NotFoundException(
            "TERMINAL_NOT_FOUND", "Terminal does not belong to this branch");
      }
      debt.setTerminal(terminal);
    }

    if (shiftId != null) {
      Shift shift = shiftService.require(orgId, shiftId);
      if (!shift.getBranch().getId().equals(branchId)) {
        throw new NotFoundException("SHIFT_NOT_FOUND", "Shift does not belong to this branch");
      }
      debt.setShift(shift);
    }

    return customerDebtRepository.save(debt);
  }

  @Override
  @Transactional(readOnly = true)
  public CustomerDebt require(UUID orgId, UUID debtId) {
    return customerDebtRepository
        .findByIdAndOrgId(debtId, orgId)
        .orElseThrow(
            () -> new NotFoundException("CUSTOMER_DEBT_NOT_FOUND", "Customer debt not found"));
  }

  @Override
  @Transactional
  public CustomerDebt update(
      UUID orgId, UUID debtId, DebtUpdateInput input, UUID updatedByStaffUserId) {
    staffUserService.require(orgId, updatedByStaffUserId);
    CustomerDebt debt = require(orgId, debtId);

    // Customer name/phone edits are typo-fixes and are always allowed — they
    // don't change any financial state on the debt itself, only update the
    // linked customer record. Do this first, before any status gates, so they
    // work on SETTLED, CANCELLED, or debts with recorded repayments.
    if (input.customerName() != null || input.customerPhone() != null) {
      String name = input.customerName();
      if (name != null && name.trim().isEmpty()) {
        throw new BadRequestException("CUSTOMER_NAME_REQUIRED", "Customer name cannot be empty.");
      }
      String phone = input.customerPhone();
      if (phone != null) {
        phone = phone.trim();
      }
      customerService.update(orgId, debt.getCustomer().getId(), name, phone, null, null);
    }

    if (input.issuedBy() != null) {
      debt.setIssuedBy(normalizeIssuedBy(input.issuedBy()));
    }

    boolean touchesFinancials =
        input.reassignedCustomerId() != null
            || input.amount() != null
            || input.outstanding() != null
            || input.dueDate() != null
            || input.notes() != null;
    if (!touchesFinancials) {
      return customerDebtRepository.save(debt);
    }

    if (debt.getStatus() == CustomerDebtStatus.CANCELLED) {
      throw new BadRequestException("DEBT_CANCELLED", "Cannot update a cancelled debt.");
    }
    if (debt.getStatus() == CustomerDebtStatus.SETTLED) {
      throw new BadRequestException("DEBT_SETTLED", "Cannot update a settled debt.");
    }
    BigDecimal currentSettled =
        debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO;
    if (currentSettled.compareTo(BigDecimal.ZERO) > 0) {
      throw new BadRequestException(
          "DEBT_HAS_REPAYMENTS",
          "Cannot edit debt once repayments have been recorded. Use Record payment to add more.");
    }
    if (input.reassignedCustomerId() != null) {
      debt.setCustomer(customerService.require(orgId, input.reassignedCustomerId()));
    }
    if (input.amount() != null) {
      if (input.amount().compareTo(BigDecimal.ZERO) <= 0) {
        throw new BadRequestException("INVALID_AMOUNT", "Amount must be positive.");
      }
      BigDecimal settled =
          debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO;
      if (input.amount().compareTo(settled) < 0) {
        throw new BadRequestException(
            "AMOUNT_BELOW_SETTLED", "Original amount cannot be less than amount already repaid.");
      }
      debt.setAmount(input.amount());
    }
    if (input.outstanding() != null) {
      BigDecimal orig = debt.getAmount() != null ? debt.getAmount() : BigDecimal.ZERO;
      BigDecimal outstanding = input.outstanding();
      if (outstanding.compareTo(BigDecimal.ZERO) < 0) {
        throw new BadRequestException("BALANCE_NEGATIVE", "Balance cannot be negative.");
      }
      if (outstanding.compareTo(orig) > 0) {
        throw new BadRequestException(
            "BALANCE_EXCEEDS_ORIGINAL", "Balance cannot exceed the original debt.");
      }
      BigDecimal newSettled = orig.subtract(outstanding);
      debt.setAmountSettled(newSettled);
      debt.setStatus(
          outstanding.compareTo(BigDecimal.ZERO) <= 0
              ? CustomerDebtStatus.SETTLED
              : newSettled.compareTo(BigDecimal.ZERO) > 0
                  ? CustomerDebtStatus.PARTIAL
                  : CustomerDebtStatus.OPEN);
    }
    if (input.dueDate() != null) {
      debt.setDueDate(input.dueDate());
    }
    if (input.notes() != null) {
      String n = input.notes().trim();
      debt.setNotes(n.isEmpty() ? null : n);
    }
    return customerDebtRepository.save(debt);
  }

  private static String normalizeIssuedBy(String issuedBy) {
    if (issuedBy == null) {
      return null;
    }
    String trimmed = issuedBy.trim();
    return trimmed.isEmpty() ? null : trimmed;
  }

  @Override
  @Transactional
  public CustomerDebt cancel(UUID orgId, UUID debtId, UUID cancelledByStaffUserId) {
    var cancelledBy = staffUserService.require(orgId, cancelledByStaffUserId);
    CustomerDebt debt = require(orgId, debtId);
    if (debt.getStatus() == CustomerDebtStatus.CANCELLED) {
      throw new BadRequestException("DEBT_ALREADY_CANCELLED", "Debt is already cancelled.");
    }
    BigDecimal currentSettled =
        debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO;
    if (currentSettled.compareTo(BigDecimal.ZERO) > 0) {
      throw new BadRequestException(
          "DEBT_HAS_REPAYMENTS", "Cannot clear debt once repayments have been recorded.");
    }
    debt.setStatus(CustomerDebtStatus.CANCELLED);
    debt.setCancelledAt(Instant.now(clock));
    debt.setCancelledBy(cancelledBy);
    return customerDebtRepository.save(debt);
  }

  @Override
  @Transactional
  public void cancelDebtsForSale(UUID orgId, UUID saleId, UUID cancelledByStaffUserId) {
    List<CustomerDebt> debts = customerDebtRepository.findAllBySaleIdAndOrgId(saleId, orgId);
    for (CustomerDebt debt : debts) {
      if (debt.getStatus() == CustomerDebtStatus.CANCELLED
          || debt.getStatus() == CustomerDebtStatus.SETTLED) {
        continue;
      }
      BigDecimal settled =
          debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO;
      if (settled.compareTo(BigDecimal.ZERO) > 0) {
        throw new BadRequestException(
            "DEBT_HAS_REPAYMENTS",
            "Cannot refund sale: linked debt has repayments. Settle or clear debt first.");
      }
      cancel(orgId, debt.getId(), cancelledByStaffUserId);
    }
  }

  @Override
  @Transactional
  public CustomerDebt settle(
      UUID orgId, UUID debtId, BigDecimal paymentAmount, UUID settledByStaffUserId) {
    StaffUser settledBy = staffUserService.require(orgId, settledByStaffUserId);
    CustomerDebt debt = require(orgId, debtId);
    validateDebtSettleable(debt);
    validatePositivePayment(paymentAmount);
    BigDecimal outstandingBefore = outstandingOf(debt);
    if (paymentAmount.compareTo(outstandingBefore) > 0) {
      throw new BadRequestException(
          "PAYMENT_EXCEEDS_DEBT", "Payment exceeds the outstanding amount.");
    }
    BigDecimal customerTotalBefore =
        customerTotalPendingBefore(
            orgId, debt.getBranch().getId(), debt.getCustomer().getName(), outstandingBefore);
    BigDecimal customerTotalAfter =
        customerTotalBefore.subtract(paymentAmount).max(BigDecimal.ZERO);

    BigDecimal previousPaid = debt.getAmountSettled();
    CustomerDebtStatus previousStatus = debt.getStatus();
    applySettlement(debt, paymentAmount);
    CustomerDebt saved = customerDebtRepository.save(debt);
    BigDecimal outstandingAfter = outstandingOf(saved);

    CustomerDebtRepayment repayment =
        buildRepayment(
            saved,
            UUID.randomUUID(),
            "SINGLE",
            paymentAmount,
            outstandingBefore,
            outstandingAfter,
            customerTotalBefore,
            customerTotalAfter,
            Instant.now(clock),
            settledBy);
    repaymentRepository.save(repayment);

    auditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .branchId(saved.getBranch().getId())
            .actorStaffUserId(settledByStaffUserId)
            .action(AuditAction.SETTLE)
            .module(AuditModule.DEBT)
            .entityType("CUSTOMER_DEBT")
            .entityId(saved.getId())
            .resourceDisplayName(saved.getCustomer().getName())
            .description("Settled debt payment of " + paymentAmount)
            .beforeState(Map.of("amountSettled", previousPaid, "status", previousStatus.name()))
            .afterState(
                Map.of(
                    "amountSettled", saved.getAmountSettled(), "status", saved.getStatus().name()))
            .outcome(AuditOutcome.SUCCESS)
            .tamperVault(true)
            .build());
    return saved;
  }

  @Override
  @Transactional
  public CustomerDebtBulkSettleResult settleCustomerDebts(
      UUID orgId,
      UUID branchId,
      UUID customerId,
      BigDecimal paymentAmount,
      UUID settledByStaffUserId) {
    StaffUser settledBy = staffUserService.require(orgId, settledByStaffUserId);
    branchService.require(orgId, branchId);
    Customer customer = customerService.require(orgId, customerId);
    validatePositivePayment(paymentAmount);

    List<CustomerDebt> debts =
        customerDebtRepository.findUnsettledByCustomerOrderByCreatedAtAsc(
            orgId, branchId, customerId);
    CustomerDebtBulkSettleResult result =
        allocatePaymentAcrossDebts(
            orgId, branchId, customer.getName(), debts, paymentAmount, settledBy, "BULK_CUSTOMER");
    auditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .branchId(branchId)
            .actorStaffUserId(settledByStaffUserId)
            .action(AuditAction.SETTLE)
            .module(AuditModule.DEBT)
            .entityType("CUSTOMER_DEBT_BULK")
            .entityId(customerId)
            .resourceDisplayName(customer.getName())
            .description(
                "Bulk settled "
                    + result.allocations().size()
                    + " customer debts totaling "
                    + paymentAmount)
            .metadata(
                Map.of("debtCount", result.allocations().size(), "paymentAmount", paymentAmount))
            .outcome(AuditOutcome.SUCCESS)
            .tamperVault(true)
            .build());
    return result;
  }

  @Override
  @Transactional
  public CustomerDebtBulkSettleResult settleCustomerDebtsByName(
      UUID orgId,
      UUID branchId,
      String customerName,
      BigDecimal paymentAmount,
      UUID settledByStaffUserId) {
    StaffUser settledBy = staffUserService.require(orgId, settledByStaffUserId);
    branchService.require(orgId, branchId);
    validatePositivePayment(paymentAmount);
    if (customerName == null || customerName.trim().isEmpty()) {
      throw new BadRequestException("CUSTOMER_NAME_REQUIRED", "Customer name is required.");
    }

    String trimmedName = customerName.trim();
    List<CustomerDebt> debts =
        customerDebtRepository.findUnsettledByCustomerNameOrderByCreatedAtAsc(
            orgId, branchId, trimmedName);
    CustomerDebtBulkSettleResult result =
        allocatePaymentAcrossDebts(
            orgId, branchId, trimmedName, debts, paymentAmount, settledBy, "BULK_BY_NAME");
    auditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .branchId(branchId)
            .actorStaffUserId(settledByStaffUserId)
            .action(AuditAction.SETTLE)
            .module(AuditModule.DEBT)
            .entityType("CUSTOMER_DEBT_BULK")
            .entityId(result.allocations().isEmpty() ? null : result.allocations().get(0).debtId())
            .resourceDisplayName(trimmedName)
            .description(
                "Bulk settled "
                    + result.allocations().size()
                    + " customer debts totaling "
                    + paymentAmount)
            .metadata(
                Map.of("debtCount", result.allocations().size(), "paymentAmount", paymentAmount))
            .outcome(AuditOutcome.SUCCESS)
            .tamperVault(true)
            .build());
    return result;
  }

  private CustomerDebtBulkSettleResult allocatePaymentAcrossDebts(
      UUID orgId,
      UUID branchId,
      String customerName,
      List<CustomerDebt> debts,
      BigDecimal paymentAmount,
      StaffUser settledBy,
      String settlementMode) {
    if (debts.isEmpty()) {
      throw new BadRequestException(
          "NO_OUTSTANDING_DEBT", "Customer has no outstanding debts at this branch.");
    }

    BigDecimal totalOutstanding =
        debts.stream()
            .map(CustomerDebtServiceImpl::outstandingOf)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    if (paymentAmount.compareTo(totalOutstanding) > 0) {
      throw new BadRequestException(
          "PAYMENT_EXCEEDS_TOTAL", "Payment exceeds the customer's total outstanding amount.");
    }

    BigDecimal customerTotalBefore =
        customerTotalPendingBefore(orgId, branchId, customerName, totalOutstanding);
    BigDecimal customerTotalAfter =
        customerTotalBefore.subtract(paymentAmount).max(BigDecimal.ZERO);
    UUID paymentBatchId = UUID.randomUUID();
    Instant paidAt = Instant.now(clock);

    BigDecimal remaining = paymentAmount;
    List<CustomerDebtBulkSettleAllocation> allocations = new ArrayList<>();
    List<CustomerDebtRepayment> repaymentsToSave = new ArrayList<>();
    for (CustomerDebt debt : debts) {
      if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
        break;
      }
      BigDecimal outstandingBefore = outstandingOf(debt);
      BigDecimal applied = remaining.min(outstandingBefore);
      applySettlement(debt, applied);
      CustomerDebt savedDebt = customerDebtRepository.save(debt);
      BigDecimal outstandingAfter = outstandingOf(savedDebt);
      allocations.add(
          new CustomerDebtBulkSettleAllocation(
              savedDebt.getId(),
              applied,
              outstandingBefore,
              outstandingAfter,
              savedDebt.getStatus()));
      repaymentsToSave.add(
          buildRepayment(
              savedDebt,
              paymentBatchId,
              settlementMode,
              applied,
              outstandingBefore,
              outstandingAfter,
              customerTotalBefore,
              customerTotalAfter,
              paidAt,
              settledBy));
      remaining = remaining.subtract(applied);
    }
    if (!repaymentsToSave.isEmpty()) {
      repaymentRepository.saveAll(repaymentsToSave);
    }

    BigDecimal totalApplied = paymentAmount.subtract(remaining);
    return new CustomerDebtBulkSettleResult(
        paymentAmount, totalApplied, remaining, List.copyOf(allocations));
  }

  private BigDecimal customerTotalPendingBefore(
      UUID orgId, UUID branchId, String customerName, BigDecimal fallbackMin) {
    if (customerName == null || customerName.trim().isEmpty()) {
      return fallbackMin;
    }
    BigDecimal pending =
        customerDebtRepository.sumPendingOutstandingByCustomerName(orgId, branchId, customerName);
    if (pending == null || pending.compareTo(fallbackMin) < 0) {
      return fallbackMin;
    }
    return pending;
  }

  private static CustomerDebtRepayment buildRepayment(
      CustomerDebt debt,
      UUID paymentBatchId,
      String settlementMode,
      BigDecimal paymentAmount,
      BigDecimal debtBalanceBefore,
      BigDecimal debtBalanceAfter,
      BigDecimal customerTotalBefore,
      BigDecimal customerTotalAfter,
      Instant paidAt,
      StaffUser recordedBy) {
    CustomerDebtRepayment r = new CustomerDebtRepayment();
    r.setOrg(debt.getOrg());
    r.setBranch(debt.getBranch());
    r.setCustomer(debt.getCustomer());
    r.setDebt(debt);
    r.setPaymentBatchId(paymentBatchId);
    r.setSettlementMode(settlementMode);
    r.setPaymentAmount(paymentAmount);
    r.setDebtBalanceBefore(debtBalanceBefore);
    r.setDebtBalanceAfter(debtBalanceAfter);
    r.setCustomerTotalBefore(customerTotalBefore);
    r.setCustomerTotalAfter(customerTotalAfter);
    r.setCurrency(debt.getCurrency() != null ? debt.getCurrency() : DEFAULT_CURRENCY);
    r.setPaidAt(paidAt);
    r.setRecordedBy(recordedBy);
    return r;
  }

  private static void validateDebtSettleable(CustomerDebt debt) {
    if (debt.getStatus() == CustomerDebtStatus.CANCELLED) {
      throw new BadRequestException("DEBT_CANCELLED", "Cannot settle a cancelled debt.");
    }
    if (debt.getStatus() == CustomerDebtStatus.SETTLED) {
      throw new BadRequestException("DEBT_ALREADY_SETTLED", "Debt is already fully settled.");
    }
  }

  private static void validatePositivePayment(BigDecimal paymentAmount) {
    if (paymentAmount == null || paymentAmount.compareTo(BigDecimal.ZERO) <= 0) {
      throw new BadRequestException("INVALID_PAYMENT", "Payment amount must be positive.");
    }
  }

  private static BigDecimal outstandingOf(CustomerDebt debt) {
    BigDecimal settled =
        debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO;
    return debt.getAmount().subtract(settled);
  }

  private static void applySettlement(CustomerDebt debt, BigDecimal paymentAmount) {
    BigDecimal newSettled =
        (debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO)
            .add(paymentAmount);
    debt.setAmountSettled(newSettled);
    debt.setStatus(
        newSettled.compareTo(debt.getAmount()) >= 0
            ? CustomerDebtStatus.SETTLED
            : CustomerDebtStatus.PARTIAL);
  }

  @Override
  @Transactional(readOnly = true)
  public Page<CustomerDebt> listByBranch(UUID orgId, UUID branchId, Pageable pageable) {
    return listByBranch(orgId, branchId, null, pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public Page<CustomerDebt> listByBranch(
      UUID orgId, UUID branchId, List<CustomerDebtStatus> statuses, Pageable pageable) {
    return listByBranch(orgId, branchId, statuses, null, null, pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public Page<CustomerDebt> listByBranch(
      UUID orgId,
      UUID branchId,
      List<CustomerDebtStatus> statuses,
      Instant fromInstant,
      Instant toInstant,
      Pageable pageable) {
    branchService.require(orgId, branchId);
    boolean hasStatuses = statuses != null && !statuses.isEmpty();
    boolean hasDates = fromInstant != null && toInstant != null;

    if (hasStatuses && hasDates) {
      List<String> statusNames = statuses.stream().map(Enum::name).toList();
      return customerDebtRepository.findAllByOrgIdAndBranchIdAndStatusInAndCreatedAtBetween(
          orgId, branchId, statusNames, fromInstant, toInstant, pageable);
    }
    if (hasStatuses) {
      List<String> statusNames = statuses.stream().map(Enum::name).toList();
      return customerDebtRepository.findAllByOrgIdAndBranchIdAndStatusIn(
          orgId, branchId, statusNames, pageable);
    }
    if (hasDates) {
      return customerDebtRepository.findAllByOrgIdAndBranchIdAndCreatedAtBetween(
          orgId, branchId, fromInstant, toInstant, pageable);
    }
    return customerDebtRepository.findAllByOrgIdAndBranchId(orgId, branchId, pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public BigDecimal sumPendingOutstanding(UUID orgId, UUID branchId) {
    branchService.require(orgId, branchId);
    BigDecimal v =
        customerDebtRepository.sumOutstandingByOrgIdAndBranchIdAndStatusIn(
            orgId, branchId, List.of("OPEN", "PARTIAL"));
    return v != null ? v : BigDecimal.ZERO;
  }

  @Override
  @Transactional(readOnly = true)
  public Page<CustomerDebt> listByCustomer(UUID orgId, UUID customerId, Pageable pageable) {
    customerService.require(orgId, customerId);
    return customerDebtRepository.findAllByOrgIdAndCustomerId(orgId, customerId, pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public List<com.blinc.xpos.modules.debt.dto.DebtGroupSummaryProjection> findGroupedDebts(
      UUID orgId,
      UUID branchId,
      String groupBy,
      List<CustomerDebtStatus> statuses,
      Instant fromInstant,
      Instant toInstant) {
    branchService.require(orgId, branchId);
    List<String> statusNames = statuses != null ? statuses.stream().map(Enum::name).toList() : null;
    return customerDebtRepository.findGroupedDebts(
        orgId, branchId, groupBy, statusNames, fromInstant, toInstant);
  }

  @Override
  @Transactional(readOnly = true)
  public CustomerDebtRepaymentHistoryResult getDebtRepaymentHistory(
      UUID orgId, UUID branchId, UUID debtId) {
    Branch branch = branchService.require(orgId, branchId);
    ZoneId zone = resolveZone(branch);
    CustomerDebt debt = require(orgId, debtId);
    if (!debt.getBranch().getId().equals(branchId)) {
      throw new NotFoundException("CUSTOMER_DEBT_NOT_FOUND", "Customer debt not found");
    }

    List<CustomerDebtRepayment> repayments =
        repaymentRepository.findAllByOrgIdAndBranchIdAndDebtIdOrderByPaidAtDesc(
            orgId, branchId, debtId);
    BigDecimal totalOriginal = debt.getAmount() != null ? debt.getAmount() : BigDecimal.ZERO;
    BigDecimal totalRepaid =
        debt.getAmountSettled() != null ? debt.getAmountSettled() : BigDecimal.ZERO;
    BigDecimal currentOutstanding = outstandingOf(debt);
    BigDecimal trackedRepaid = sumPaymentAmounts(repayments);
    BigDecimal untrackedLegacyRepaid = totalRepaid.subtract(trackedRepaid).max(BigDecimal.ZERO);
    List<CustomerDebtDailyRepaymentSummary> dailyTotals = buildDailyTotals(repayments, zone, true);

    return new CustomerDebtRepaymentHistoryResult(
        branchId,
        zone,
        debt.getCustomer().getName(),
        debt.getCustomer().getPhone(),
        debtId,
        totalOriginal,
        totalRepaid,
        currentOutstanding,
        trackedRepaid,
        untrackedLegacyRepaid,
        dailyTotals,
        repayments);
  }

  @Override
  @Transactional(readOnly = true)
  public CustomerDebtRepaymentHistoryResult getBranchRepaymentHistory(
      UUID orgId, UUID branchId, String customerName, LocalDate fromDate, LocalDate toDate) {
    Branch branch = branchService.require(orgId, branchId);
    ZoneId zone = resolveZone(branch);
    String trimmedName =
        customerName != null && !customerName.trim().isEmpty() ? customerName.trim() : null;
    if (fromDate != null && toDate != null && toDate.isBefore(fromDate)) {
      throw new BadRequestException("INVALID_DATE_RANGE", "toDate must not be before fromDate");
    }

    boolean hasRange = fromDate != null || toDate != null;
    List<CustomerDebtRepayment> repayments =
        loadBranchRepayments(orgId, branchId, trimmedName, fromDate, toDate, zone);
    BigDecimal trackedRepaid = sumPaymentAmounts(repayments);
    if (trimmedName != null) {
      return buildCustomerScopedHistory(
          orgId, branchId, zone, trimmedName, hasRange, trackedRepaid, repayments);
    }

    BigDecimal branchPending = sumPendingOutstanding(orgId, branchId);
    return new CustomerDebtRepaymentHistoryResult(
        branchId,
        zone,
        null,
        null,
        null,
        BigDecimal.ZERO,
        trackedRepaid,
        branchPending,
        trackedRepaid,
        BigDecimal.ZERO,
        buildDailyTotals(repayments, zone, false),
        repayments);
  }

  private List<CustomerDebtRepayment> loadBranchRepayments(
      UUID orgId,
      UUID branchId,
      String trimmedName,
      LocalDate fromDate,
      LocalDate toDate,
      ZoneId zone) {
    boolean hasRange = fromDate != null || toDate != null;
    if (!hasRange) {
      return trimmedName != null
          ? repaymentRepository.findAllByOrgIdAndBranchIdAndCustomerNameOrderByPaidAtDesc(
              orgId, branchId, trimmedName)
          : repaymentRepository.findAllByOrgIdAndBranchIdOrderByPaidAtDesc(orgId, branchId);
    }
    Instant fromTs =
        (fromDate != null ? fromDate : LocalDate.of(2000, 1, 1)).atStartOfDay(zone).toInstant();
    Instant toTs =
        (toDate != null ? toDate : LocalDate.of(2100, 1, 1))
            .plusDays(1)
            .atStartOfDay(zone)
            .toInstant();
    return trimmedName != null
        ? repaymentRepository
            .findAllByOrgIdAndBranchIdAndCustomerNameAndPaidAtBetweenOrderByPaidAtDesc(
                orgId, branchId, trimmedName, fromTs, toTs)
        : repaymentRepository.findAllByOrgIdAndBranchIdAndPaidAtBetweenOrderByPaidAtDesc(
            orgId, branchId, fromTs, toTs);
  }

  private CustomerDebtRepaymentHistoryResult buildCustomerScopedHistory(
      UUID orgId,
      UUID branchId,
      ZoneId zone,
      String trimmedName,
      boolean hasRange,
      BigDecimal trackedRepaid,
      List<CustomerDebtRepayment> repayments) {
    List<CustomerDebt> customerDebts =
        customerDebtRepository.findNonCancelledByCustomerNameAndBranch(
            orgId, branchId, trimmedName);
    BigDecimal totalOriginal =
        customerDebts.stream()
            .map(d -> d.getAmount() != null ? d.getAmount() : BigDecimal.ZERO)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal totalRepaidAllTime =
        customerDebts.stream()
            .map(d -> d.getAmountSettled() != null ? d.getAmountSettled() : BigDecimal.ZERO)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal currentOutstanding =
        customerDebts.stream()
            .map(CustomerDebtServiceImpl::outstandingOf)
            .reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal trackedAllTime =
        hasRange
            ? sumPaymentAmounts(
                repaymentRepository.findAllByOrgIdAndBranchIdAndCustomerNameOrderByPaidAtDesc(
                    orgId, branchId, trimmedName))
            : trackedRepaid;
    BigDecimal untrackedLegacy = totalRepaidAllTime.subtract(trackedAllTime).max(BigDecimal.ZERO);
    String phone =
        customerDebts.stream()
            .map(d -> d.getCustomer().getPhone())
            .filter(p -> p != null && !p.isBlank())
            .findFirst()
            .orElse(null);

    return new CustomerDebtRepaymentHistoryResult(
        branchId,
        zone,
        trimmedName,
        phone,
        null,
        totalOriginal,
        totalRepaidAllTime,
        currentOutstanding,
        trackedRepaid,
        untrackedLegacy,
        buildDailyTotals(repayments, zone, true),
        repayments);
  }

  private static ZoneId resolveZone(Branch branch) {
    if (branch.getTimezone() != null && !branch.getTimezone().isBlank()) {
      return ZoneId.of(branch.getTimezone());
    }
    return DEFAULT_ZONE;
  }

  private static BigDecimal sumPaymentAmounts(List<CustomerDebtRepayment> repayments) {
    return repayments.stream()
        .map(r -> r.getPaymentAmount() != null ? r.getPaymentAmount() : BigDecimal.ZERO)
        .reduce(BigDecimal.ZERO, BigDecimal::add);
  }

  private static List<CustomerDebtDailyRepaymentSummary> buildDailyTotals(
      List<CustomerDebtRepayment> repayments, ZoneId zone, boolean includeCustomerTotals) {
    if (repayments.isEmpty()) {
      return List.of();
    }
    Map<LocalDate, List<CustomerDebtRepayment>> byDate = new TreeMap<>(Comparator.reverseOrder());
    for (CustomerDebtRepayment r : repayments) {
      LocalDate day = r.getPaidAt().atZone(zone).toLocalDate();
      byDate.computeIfAbsent(day, k -> new ArrayList<>()).add(r);
    }

    List<CustomerDebtDailyRepaymentSummary> result = new ArrayList<>(byDate.size());
    for (Map.Entry<LocalDate, List<CustomerDebtRepayment>> entry : byDate.entrySet()) {
      List<CustomerDebtRepayment> dayList = new ArrayList<>(entry.getValue());
      dayList.sort(Comparator.comparing(CustomerDebtRepayment::getPaidAt));

      BigDecimal totalRepaid = sumPaymentAmounts(dayList);
      Set<UUID> batches = new HashSet<>();
      for (CustomerDebtRepayment r : dayList) {
        batches.add(r.getPaymentBatchId());
      }
      BigDecimal firstBefore =
          includeCustomerTotals ? dayList.get(0).getCustomerTotalBefore() : null;
      BigDecimal lastAfter =
          includeCustomerTotals ? dayList.get(dayList.size() - 1).getCustomerTotalAfter() : null;
      result.add(
          new CustomerDebtDailyRepaymentSummary(
              entry.getKey(), totalRepaid, batches.size(), firstBefore, lastAfter));
    }
    return result;
  }
}
