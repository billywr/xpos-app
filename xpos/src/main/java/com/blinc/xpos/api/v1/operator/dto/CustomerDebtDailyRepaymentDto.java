package com.blinc.xpos.api.v1.operator.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CustomerDebtDailyRepaymentDto(
    LocalDate date,
    BigDecimal totalRepaid,
    int paymentCount,
    BigDecimal customerTotalBeforeFirstPayment,
    BigDecimal customerTotalAfterLastPayment) {}
