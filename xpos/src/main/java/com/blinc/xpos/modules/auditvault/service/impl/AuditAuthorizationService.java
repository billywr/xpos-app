package com.blinc.xpos.modules.auditvault.service.impl;

import com.blinc.xpos.common.audit.AuditPermission;
import com.blinc.xpos.common.constants.enums.StatusCommon;
import com.blinc.xpos.common.error.ForbiddenException;
import com.blinc.xpos.common.security.CurrentPrincipal;
import com.blinc.xpos.common.security.CurrentPrincipalResolver;
import com.blinc.xpos.config.security.XposSecurityProperties;
import com.blinc.xpos.modules.auditvault.domain.StaffPermission;
import com.blinc.xpos.modules.auditvault.repository.StaffPermissionRepository;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.repository.StaffUserRepository;
import com.blinc.xpos.modules.organization.service.OrgService;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Enforces org-level audit feature availability, tenant isolation, and granular permissions. */
@Service
public class AuditAuthorizationService {

  private final OrgService orgService;
  private final StaffUserRepository staffUserRepository;
  private final StaffPermissionRepository staffPermissionRepository;
  private final XposSecurityProperties securityProperties;
  private final CurrentPrincipalResolver currentPrincipalResolver;

  public AuditAuthorizationService(
      OrgService orgService,
      StaffUserRepository staffUserRepository,
      StaffPermissionRepository staffPermissionRepository,
      XposSecurityProperties securityProperties,
      CurrentPrincipalResolver currentPrincipalResolver) {
    this.orgService = Objects.requireNonNull(orgService);
    this.staffUserRepository = Objects.requireNonNull(staffUserRepository);
    this.staffPermissionRepository = Objects.requireNonNull(staffPermissionRepository);
    this.securityProperties = Objects.requireNonNull(securityProperties);
    this.currentPrincipalResolver = Objects.requireNonNull(currentPrincipalResolver);
  }

  @Transactional(readOnly = true)
  public void requireAuditTrailAccess(UUID orgId, AuditPermission permission) {
    Org org = orgService.require(orgId);
    if (permission != AuditPermission.MANAGE_AUDIT_SETTINGS && !org.isAuditTrailEnabled()) {
      throw new ForbiddenException(
          "AUDIT_TRAIL_DISABLED", "Audit trail is disabled for this organization.");
    }
    if (!hasPermission(orgId, permission)) {
      throw new ForbiddenException(
          "AUDIT_PERMISSION_DENIED",
          "You do not have permission (" + permission.name() + ") to perform this action.");
    }
  }

  @Transactional(readOnly = true)
  public boolean hasPermission(UUID orgId, AuditPermission permission) {
    CurrentPrincipal principal = currentPrincipalResolver.require();
    String adminRole = securityProperties.getRoles().getAdmin();
    boolean isAdmin =
        principal.roles().stream()
            .anyMatch(r -> r.equals(adminRole) || r.equals("ROLE_" + adminRole));

    Optional<StaffUser> staffInOrg = resolveStaffUser(orgId, principal);
    if (staffInOrg.isPresent()) {
      StaffUser staff = staffInOrg.get();
      if (staff.getStatus() != StatusCommon.ACTIVE) {
        return false;
      }
      Optional<StaffPermission> override =
          staffPermissionRepository.findByOrgIdAndStaffUserIdAndPermission(
              orgId, staff.getId(), permission);
      if (override.isPresent()) {
        return override.get().isGranted();
      }
      if (!isAdmin) {
        return false;
      }
      return permission != AuditPermission.VIEW_SENSITIVE_AUDIT_FIELDS;
    }

    // Tenant isolation: if the user belongs to another org as a staff user, deny access to this org
    boolean belongsToAnyOrg =
        principal.iamUserId() != null
            && !staffUserRepository.findAllByIamUserId(principal.iamUserId()).isEmpty();
    if (belongsToAnyOrg) {
      return false;
    }

    // Platform/bootstrap admin with no StaffUser row yet
    return isAdmin && permission != AuditPermission.VIEW_SENSITIVE_AUDIT_FIELDS;
  }

  private Optional<StaffUser> resolveStaffUser(UUID orgId, CurrentPrincipal principal) {
    if (principal.iamUserId() != null && !principal.iamUserId().isBlank()) {
      Optional<StaffUser> byIam =
          staffUserRepository.findByOrgIdAndIamUserId(orgId, principal.iamUserId());
      if (byIam.isPresent()) {
        return byIam;
      }
    }
    if (principal.username() != null && !principal.username().isBlank()) {
      return staffUserRepository.findByOrgIdAndUsernameIgnoreCase(orgId, principal.username());
    }
    return Optional.empty();
  }
}
