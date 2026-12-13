package com.blinc.xpos.modules.auditvault.service;

import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditOutcome;
import java.time.Instant;
import java.util.UUID;
import lombok.Builder;

@Builder
public record AuditQueryFilter(
    UUID orgId,
    UUID branchId,
    UUID actorStaffUserId,
    AuditActorType actorType,
    String action,
    String module,
    String entityType,
    UUID entityId,
    AuditOutcome outcome,
    Instant from,
    Instant to,
    String ipAddress,
    String search) {}
