package com.blinc.xpos.api.v1.admin.audit.dto;

public record AuditSummaryResponse(
    long totalEvents,
    long successCount,
    long failureCount,
    long deniedCount,
    long partialSuccessCount,
    long activeUsersCount) {}
