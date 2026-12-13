package com.blinc.xpos.modules.auditvault.service.impl;

import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditContext;
import com.blinc.xpos.common.audit.AuditContextHolder;
import com.blinc.xpos.common.audit.AuditDiffService;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditFieldChange;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.AuditRedactionService;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.modules.auditvault.domain.AuditLog;
import com.blinc.xpos.modules.auditvault.repository.AuditLogRepository;
import com.blinc.xpos.modules.auditvault.service.AuditVaultRecordService;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.domain.Terminal;
import com.blinc.xpos.modules.organization.repository.BranchRepository;
import com.blinc.xpos.modules.organization.repository.OrgRepository;
import com.blinc.xpos.modules.organization.repository.StaffUserRepository;
import com.blinc.xpos.modules.organization.repository.TerminalRepository;
import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
public class EnterpriseAuditServiceImpl implements EnterpriseAuditService {

  private final AuditLogRepository auditLogRepository;
  private final OrgRepository orgRepository;
  private final BranchRepository branchRepository;
  private final TerminalRepository terminalRepository;
  private final StaffUserRepository staffUserRepository;
  private final AuditDiffService diffService;
  private final AuditRedactionService redactionService;
  private final AuditVaultRecordService auditVaultRecordService;
  private final Clock clock;

  public EnterpriseAuditServiceImpl(
      AuditLogRepository auditLogRepository,
      OrgRepository orgRepository,
      BranchRepository branchRepository,
      TerminalRepository terminalRepository,
      StaffUserRepository staffUserRepository,
      AuditDiffService diffService,
      AuditRedactionService redactionService,
      @Lazy AuditVaultRecordService auditVaultRecordService,
      Clock clock) {
    this.auditLogRepository = Objects.requireNonNull(auditLogRepository);
    this.orgRepository = Objects.requireNonNull(orgRepository);
    this.branchRepository = Objects.requireNonNull(branchRepository);
    this.terminalRepository = Objects.requireNonNull(terminalRepository);
    this.staffUserRepository = Objects.requireNonNull(staffUserRepository);
    this.diffService = Objects.requireNonNull(diffService);
    this.redactionService = Objects.requireNonNull(redactionService);
    this.auditVaultRecordService = Objects.requireNonNull(auditVaultRecordService);
    this.clock = Objects.requireNonNull(clock);
  }

  @Override
  @Transactional(propagation = Propagation.REQUIRED)
  public void record(AuditEventCommand command) {
    persistEvent(command);
  }

  @Override
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void recordDetached(AuditEventCommand command) {
    try {
      persistEvent(command);
    } catch (Exception ex) {
      log.error(
          "Failed to persist detached audit event action={} module={} entityType={} entityId={}",
          command.action(),
          command.module(),
          command.entityType(),
          command.entityId(),
          ex);
    }
  }

  private void persistEvent(AuditEventCommand command) {
    Instant now = Instant.now(clock);
    AuditContext ctx = AuditContextHolder.get();

    Org org = command.orgId() != null ? orgRepository.findById(command.orgId()).orElse(null) : null;
    Branch branch =
        (org != null && command.branchId() != null)
            ? branchRepository.findByIdAndOrgId(command.branchId(), org.getId()).orElse(null)
            : null;
    Terminal terminal =
        (org != null && command.terminalId() != null)
            ? terminalRepository.findByIdAndOrgId(command.terminalId(), org.getId()).orElse(null)
            : null;

    String iamUserId =
        firstNonBlank(command.actorIamUserId(), ctx != null ? ctx.actorIamUserId() : null);
    String displayName =
        firstNonBlank(command.actorDisplayName(), ctx != null ? ctx.actorDisplayName() : null);
    AuditActorType actorType =
        command.actorType() != null
            ? command.actorType()
            : (ctx != null && ctx.actorType() != null ? ctx.actorType() : AuditActorType.SYSTEM);

    StaffUser actorStaff =
        resolveActorStaff(org, command.actorStaffUserId(), iamUserId, displayName);
    if (displayName == null && actorStaff != null) {
      displayName = actorStaff.getUsername();
    }
    if (displayName == null && actorType == AuditActorType.SYSTEM) {
      displayName = "system";
    }

    JsonNode beforeJson = diffService.toRedactedJson(command.beforeState());
    JsonNode afterJson = diffService.toRedactedJson(command.afterState());
    List<AuditFieldChange> changes = diffService.computeDiff(beforeJson, afterJson);
    JsonNode changesJson = diffService.toChangesJsonNode(changes);
    JsonNode metadataJson = diffService.toRedactedJson(command.metadata());

    AuditLog entry = new AuditLog();
    entry.setOrg(org);
    entry.setBranch(branch);
    entry.setTerminal(terminal);
    entry.setActorStaffUser(actorStaff);
    entry.setActorType(actorType);
    entry.setActorIamUserId(redactionService.sanitizeText(iamUserId));
    entry.setActorDisplayName(redactionService.sanitizeText(displayName));
    entry.setAction((command.action() != null ? command.action() : AuditAction.UPDATE).name());
    entry.setModule((command.module() != null ? command.module() : AuditModule.SYSTEM).name());
    entry.setEntityType(
        command.entityType() != null && !command.entityType().isBlank()
            ? redactionService.sanitizeText(command.entityType())
            : "UNKNOWN");
    entry.setEntityId(command.entityId());
    entry.setResourceDisplayName(
        truncate(redactionService.sanitizeText(command.resourceDisplayName()), 255));
    entry.setDescription(redactionService.sanitizeText(command.description()));
    entry.setBeforeJson(beforeJson);
    entry.setAfterJson(afterJson);
    entry.setChangesJson(changesJson);
    entry.setOutcome(command.outcome() != null ? command.outcome() : AuditOutcome.SUCCESS);
    entry.setFailureReason(redactionService.sanitizeText(command.failureReason()));
    entry.setIpAddress(ctx != null ? ctx.ipAddress() : null);
    entry.setUserAgent(ctx != null ? ctx.userAgent() : null);
    entry.setSessionId(ctx != null ? ctx.sessionId() : null);
    entry.setRequestId(ctx != null ? ctx.requestId() : null);
    entry.setMetadataJson(metadataJson);
    if (org != null && org.getAuditRetentionDays() > 0) {
      entry.setRetentionUntil(now.plus(Duration.ofDays(org.getAuditRetentionDays())));
    }
    entry.setCreatedAt(now);

    AuditLog saved = auditLogRepository.save(entry);

    if (command.tamperVault() && org != null && branch != null && command.entityId() != null) {
      String payloadHash =
          sha256(
              saved.getAction()
                  + "|"
                  + saved.getEntityType()
                  + "|"
                  + saved.getEntityId()
                  + "|"
                  + saved.getOutcome()
                  + "|"
                  + now);
      auditVaultRecordService.append(
          org.getId(),
          branch.getId(),
          terminal != null ? terminal.getId() : null,
          saved.getModule() + ":" + saved.getAction(),
          saved.getId(),
          payloadHash);
    }
  }

  private StaffUser resolveActorStaff(
      Org org, UUID actorStaffUserId, String iamUserId, String displayName) {
    if (org == null) {
      return null;
    }
    if (actorStaffUserId != null) {
      Optional<StaffUser> byId =
          staffUserRepository.findByIdAndOrgId(actorStaffUserId, org.getId());
      if (byId.isPresent()) {
        return byId.get();
      }
    }
    if (iamUserId != null && !iamUserId.isBlank()) {
      Optional<StaffUser> byIam =
          staffUserRepository.findByOrgIdAndIamUserId(org.getId(), iamUserId);
      if (byIam.isPresent()) {
        return byIam.get();
      }
    }
    if (displayName != null && !displayName.isBlank()) {
      return staffUserRepository
          .findByOrgIdAndUsernameIgnoreCase(org.getId(), displayName)
          .orElse(null);
    }
    return null;
  }

  private static String firstNonBlank(String a, String b) {
    if (a != null && !a.isBlank()) {
      return a;
    }
    return (b != null && !b.isBlank()) ? b : null;
  }

  private static String truncate(String s, int max) {
    if (s == null) {
      return null;
    }
    return s.length() > max ? s.substring(0, max) : s;
  }

  private static String sha256(String input) {
    try {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
    } catch (Exception e) {
      return Integer.toHexString(input.hashCode());
    }
  }
}
