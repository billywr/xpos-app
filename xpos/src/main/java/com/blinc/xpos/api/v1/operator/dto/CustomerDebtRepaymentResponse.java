package com.blinc.xpos.api.v1.operator.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CustomerDebtRepaymentResponse(
    UUID id,
    UUID paymentBatchId,
    UUID debtId,
    UUID customerId,
    String customerName,
    String customerPhone,
    String settlementMode,
    BigDecimal paymentAmount,
    BigDecimal debtOriginalAmount,
    BigDecimal debtBalanceBefore,
    BigDecimal debtBalanceAfter,
    BigDecimal customerTotalBefore,
    BigDecimal customerTotalAfter,
    String currency,
    Instant paidAt,
    LocalDate paidDate,
    UUID recordedByStaffUserId,
    String recordedByName,
    Instant debtCreatedAt,
    String debtNotes,
    String notes) {}
