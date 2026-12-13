package com.blinc.xpos.api.v1.admin.audit.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record UpdateAuditSettingsRequest(
    @NotNull Boolean auditTrailEnabled, @Min(7) @Max(3650) Integer auditRetentionDays) {}
