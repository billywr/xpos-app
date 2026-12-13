package com.blinc.xpos.common.audit;

/** Request-scoped metadata captured for audit attribution. */
public record AuditContext(
    String requestId,
    String ipAddress,
    String userAgent,
    String sessionId,
    String actorIamUserId,
    String actorDisplayName,
    AuditActorType actorType) {}
