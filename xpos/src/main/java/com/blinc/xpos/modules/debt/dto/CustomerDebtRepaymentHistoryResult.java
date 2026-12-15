package com.blinc.xpos.modules.debt.dto;

import com.blinc.xpos.modules.debt.domain.CustomerDebtRepayment;
import java.math.BigDecimal;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

public record CustomerDebtRepaymentHistoryResult(
    UUID branchId,
    ZoneId branchZone,
    String customerName,
    String customerPhone,
    UUID debtId,
    BigDecimal totalOriginal,
    BigDecimal totalRepaid,
    BigDecimal currentOutstanding,
    BigDecimal trackedRepaid,
    BigDecimal untrackedLegacyRepaid,
    List<CustomerDebtDailyRepaymentSummary> dailyTotals,
    List<CustomerDebtRepayment> repayments) {}
