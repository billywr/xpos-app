package com.blinc.xpos.api.v1.admin.audit.dto;

import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditFieldChange;
import com.blinc.xpos.common.audit.AuditOutcome;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AuditLogResponse(
    UUID id,
    UUID orgId,
    UUID branchId,
    UUID terminalId,
    UUID actorStaffUserId,
    String action,
    String entityType,
    UUID entityId,
    Object beforeJson,
    Object afterJson,
    Instant createdAt,
    AuditActorType actorType,
    String actorIamUserId,
    String actorDisplayName,
    String module,
    String resourceDisplayName,
    String description,
    List<AuditFieldChange> changes,
    AuditOutcome outcome,
    String failureReason,
    String ipAddress,
    String userAgent,
    String sessionId,
    String requestId,
    Object metadataJson,
    Instant retentionUntil) {}
