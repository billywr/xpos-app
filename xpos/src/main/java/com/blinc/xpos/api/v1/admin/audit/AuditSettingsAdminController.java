package com.blinc.xpos.api.v1.admin.audit;

import com.blinc.xpos.api.v1.admin.audit.dto.AuditSettingsResponse;
import com.blinc.xpos.api.v1.admin.audit.dto.StaffPermissionResponse;
import com.blinc.xpos.api.v1.admin.audit.dto.UpdateAuditSettingsRequest;
import com.blinc.xpos.api.v1.admin.audit.dto.UpdateStaffPermissionRequest;
import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.AuditPermission;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.modules.auditvault.domain.StaffPermission;
import com.blinc.xpos.modules.auditvault.repository.StaffPermissionRepository;
import com.blinc.xpos.modules.auditvault.service.impl.AuditAuthorizationService;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.repository.OrgRepository;
import com.blinc.xpos.modules.organization.service.OrgService;
import com.blinc.xpos.modules.organization.service.StaffUserService;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/orgs/{orgId}/audit-settings")
public class AuditSettingsAdminController {

  private final OrgService orgService;
  private final OrgRepository orgRepository;
  private final StaffUserService staffUserService;
  private final StaffPermissionRepository staffPermissionRepository;
  private final AuditAuthorizationService authorizationService;
  private final EnterpriseAuditService enterpriseAuditService;
  private final Clock clock;

  public AuditSettingsAdminController(
      OrgService orgService,
      OrgRepository orgRepository,
      StaffUserService staffUserService,
      StaffPermissionRepository staffPermissionRepository,
      AuditAuthorizationService authorizationService,
      EnterpriseAuditService enterpriseAuditService,
      Clock clock) {
    this.orgService = Objects.requireNonNull(orgService);
    this.orgRepository = Objects.requireNonNull(orgRepository);
    this.staffUserService = Objects.requireNonNull(staffUserService);
    this.staffPermissionRepository = Objects.requireNonNull(staffPermissionRepository);
    this.authorizationService = Objects.requireNonNull(authorizationService);
    this.enterpriseAuditService = Objects.requireNonNull(enterpriseAuditService);
    this.clock = Objects.requireNonNull(clock);
  }

  @GetMapping
  @Transactional(readOnly = true)
  public AuditSettingsResponse get(@PathVariable UUID orgId) {
    Org org = orgService.require(orgId);
    List<String> currentPermissions =
        Arrays.stream(AuditPermission.values())
            .filter(p -> authorizationService.hasPermission(orgId, p))
            .map(Enum::name)
            .toList();

    boolean canManage =
        authorizationService.hasPermission(orgId, AuditPermission.MANAGE_AUDIT_SETTINGS);
    List<StaffPermissionResponse> permissions =
        canManage
            ? staffPermissionRepository.findAllByOrgIdWithStaff(orgId).stream()
                .map(AuditSettingsAdminController::toPermissionResponse)
                .toList()
            : List.of();

    return new AuditSettingsResponse(
        org.isAuditTrailEnabled(), org.getAuditRetentionDays(), permissions, currentPermissions);
  }

  @PutMapping
  @Transactional
  public AuditSettingsResponse update(
      @PathVariable UUID orgId, @Valid @RequestBody UpdateAuditSettingsRequest request) {
    authorizationService.requireAuditTrailAccess(orgId, AuditPermission.MANAGE_AUDIT_SETTINGS);
    Org org = orgService.require(orgId);
    Map<String, Object> before =
        Map.of(
            "auditTrailEnabled",
            org.isAuditTrailEnabled(),
            "auditRetentionDays",
            org.getAuditRetentionDays());

    org.setAuditTrailEnabled(request.auditTrailEnabled());
    if (request.auditRetentionDays() != null) {
      org.setAuditRetentionDays(request.auditRetentionDays());
    }
    org.setUpdatedAt(Instant.now(clock));
    orgRepository.save(org);

    Map<String, Object> after =
        Map.of(
            "auditTrailEnabled",
            org.isAuditTrailEnabled(),
            "auditRetentionDays",
            org.getAuditRetentionDays());

    enterpriseAuditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .action(AuditAction.SETTING_CHANGE)
            .module(AuditModule.SETTINGS)
            .entityType("ORG_AUDIT_SETTINGS")
            .entityId(orgId)
            .resourceDisplayName(org.getName())
            .description("Updated audit trail settings")
            .beforeState(before)
            .afterState(after)
            .outcome(AuditOutcome.SUCCESS)
            .tamperVault(false)
            .build());

    return get(orgId);
  }

  @PutMapping("/permissions")
  @Transactional
  public StaffPermissionResponse updatePermission(
      @PathVariable UUID orgId, @Valid @RequestBody UpdateStaffPermissionRequest request) {
    authorizationService.requireAuditTrailAccess(orgId, AuditPermission.MANAGE_AUDIT_SETTINGS);
    Org org = orgService.require(orgId);
    StaffUser staff = staffUserService.require(orgId, request.staffUserId());
    Instant now = Instant.now(clock);

    StaffPermission existing =
        staffPermissionRepository
            .findByOrgIdAndStaffUserIdAndPermission(orgId, staff.getId(), request.permission())
            .orElse(null);

    Boolean previousGranted = existing != null ? existing.isGranted() : null;
    if (existing == null) {
      existing = new StaffPermission();
      existing.setOrg(org);
      existing.setStaffUser(staff);
      existing.setPermission(request.permission());
      existing.setCreatedAt(now);
    }
    existing.setGranted(request.granted());
    existing.setUpdatedAt(now);
    StaffPermission saved = staffPermissionRepository.save(existing);

    enterpriseAuditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .action(AuditAction.PERMISSION_CHANGE)
            .module(AuditModule.AUTH)
            .entityType("STAFF_PERMISSION")
            .entityId(saved.getId())
            .resourceDisplayName(staff.getUsername() + " / " + request.permission().name())
            .description(
                (request.granted() ? "Granted " : "Revoked ")
                    + request.permission().name()
                    + " for "
                    + staff.getUsername())
            .beforeState(
                previousGranted != null
                    ? Map.of("permission", request.permission().name(), "granted", previousGranted)
                    : null)
            .afterState(
                Map.of("permission", request.permission().name(), "granted", request.granted()))
            .outcome(AuditOutcome.SUCCESS)
            .build());

    return toPermissionResponse(saved);
  }

  private static StaffPermissionResponse toPermissionResponse(StaffPermission sp) {
    return new StaffPermissionResponse(
        sp.getId(),
        sp.getStaffUser().getId(),
        sp.getStaffUser().getUsername(),
        sp.getPermission(),
        sp.isGranted());
  }
}
