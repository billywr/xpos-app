package com.blinc.xpos.api.v1.admin.audit.dto;

import com.blinc.xpos.common.audit.AuditPermission;
import java.util.UUID;

public record StaffPermissionResponse(
    UUID id, UUID staffUserId, String username, AuditPermission permission, boolean granted) {}
