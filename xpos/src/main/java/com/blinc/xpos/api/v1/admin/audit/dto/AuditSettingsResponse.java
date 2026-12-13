package com.blinc.xpos.api.v1.admin.audit.dto;

import java.util.List;

public record AuditSettingsResponse(
    boolean auditTrailEnabled,
    int auditRetentionDays,
    List<StaffPermissionResponse> permissions,
    List<String> currentUserPermissions) {}
