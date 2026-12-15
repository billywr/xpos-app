package com.blinc.xpos.modules.debt.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CustomerDebtDailyRepaymentSummary(
    LocalDate date,
    BigDecimal totalRepaid,
    int paymentCount,
    BigDecimal customerTotalBeforeFirstPayment,
    BigDecimal customerTotalAfterLastPayment) {}
