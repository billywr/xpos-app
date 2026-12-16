package com.blinc.xpos.modules.cash.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Command input for creating a miscellaneous expense entry in a single or batch operation. */
public record MiscExpenseCreateItem(
    BigDecimal amount,
    String category,
    String description,
    String incurredBy,
    String receiptRef,
    UUID terminalId,
    UUID shiftId,
    Instant recordedAt) {}
