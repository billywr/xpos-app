package com.blinc.xpos.common.audit;

import java.util.Map;
import java.util.UUID;
import lombok.Builder;

/** Command object for recording an enterprise audit event across any module. */
@Builder
public record AuditEventCommand(
    UUID orgId,
    UUID branchId,
    UUID terminalId,
    UUID actorStaffUserId,
    AuditActorType actorType,
    String actorIamUserId,
    String actorDisplayName,
    AuditAction action,
    AuditModule module,
    String entityType,
    UUID entityId,
    String resourceDisplayName,
    String description,
    Object beforeState,
    Object afterState,
    AuditOutcome outcome,
    String failureReason,
    Map<String, Object> metadata,
    boolean tamperVault) {}
