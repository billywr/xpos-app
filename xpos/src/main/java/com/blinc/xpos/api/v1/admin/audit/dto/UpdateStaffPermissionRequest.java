package com.blinc.xpos.api.v1.admin.audit.dto;

import com.blinc.xpos.common.audit.AuditPermission;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;

public record UpdateStaffPermissionRequest(
    @NotNull UUID staffUserId, @NotNull AuditPermission permission, @NotNull Boolean granted) {}
