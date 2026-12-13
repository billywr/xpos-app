package com.blinc.xpos.modules.auditvault.service;

public record AuditSummary(
    long totalEvents,
    long successCount,
    long failureCount,
    long deniedCount,
    long partialSuccessCount,
    long activeUsersCount) {}
