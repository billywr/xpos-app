package com.blinc.xpos.api.v1.operator.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record CustomerDebtRepaymentHistoryResponse(
    UUID branchId,
    String customerName,
    String customerPhone,
    UUID debtId,
    BigDecimal totalOriginal,
    BigDecimal totalRepaid,
    BigDecimal currentOutstanding,
    BigDecimal trackedRepaid,
    BigDecimal untrackedLegacyRepaid,
    List<CustomerDebtDailyRepaymentDto> dailyTotals,
    List<CustomerDebtRepaymentResponse> repayments) {}
