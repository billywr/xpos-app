package com.blinc.xpos.api.v1.operator.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record MiscExpenseBatchCreateRequest(
    @NotEmpty(message = "At least one expense is required") @Valid
        List<MiscExpenseCreateRequest> items) {}
