package com.blinc.xpos.modules.auditvault.service.impl;

import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditContext;
import com.blinc.xpos.common.audit.AuditContextHolder;
import com.blinc.xpos.common.audit.AuditDiffService;
import com.blinc.xpos.common.audit.AuditFieldChange;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.error.NotFoundException;
import com.blinc.xpos.modules.auditvault.domain.AuditLog;
import com.blinc.xpos.modules.auditvault.repository.AuditLogRepository;
import com.blinc.xpos.modules.auditvault.repository.AuditLogSpecifications;
import com.blinc.xpos.modules.auditvault.service.AuditLogService;
import com.blinc.xpos.modules.auditvault.service.AuditQueryFilter;
import com.blinc.xpos.modules.auditvault.service.AuditSummary;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.domain.Terminal;
import com.blinc.xpos.modules.organization.service.BranchService;
import com.blinc.xpos.modules.organization.service.OrgService;
import com.blinc.xpos.modules.organization.service.StaffUserService;
import com.blinc.xpos.modules.organization.service.TerminalService;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditLogServiceImpl implements AuditLogService {

  private final AuditLogRepository auditLogRepository;
  private final OrgService orgService;
  private final BranchService branchService;
  private final TerminalService terminalService;
  private final StaffUserService staffUserService;
  private final AuditDiffService auditDiffService;
  private final Clock clock;

  public AuditLogServiceImpl(
      AuditLogRepository auditLogRepository,
      OrgService orgService,
      BranchService branchService,
      TerminalService terminalService,
      StaffUserService staffUserService,
      AuditDiffService auditDiffService,
      Clock clock) {
    this.auditLogRepository = Objects.requireNonNull(auditLogRepository);
    this.orgService = Objects.requireNonNull(orgService);
    this.branchService = Objects.requireNonNull(branchService);
    this.terminalService = Objects.requireNonNull(terminalService);
    this.staffUserService = Objects.requireNonNull(staffUserService);
    this.auditDiffService = Objects.requireNonNull(auditDiffService);
    this.clock = Objects.requireNonNull(clock);
  }

  @Override
  @Transactional
  public AuditLog append(
      UUID orgId,
      UUID branchId,
      UUID terminalId,
      UUID actorStaffUserId,
      String action,
      String entityType,
      UUID entityId,
      JsonNode beforeJson,
      JsonNode afterJson) {
    Org org = orgService.require(orgId);
    Branch branch = branchId != null ? branchService.require(orgId, branchId) : null;
    Terminal terminal = terminalId != null ? terminalService.require(orgId, terminalId) : null;
    StaffUser actor =
        actorStaffUserId != null ? staffUserService.require(orgId, actorStaffUserId) : null;
    Instant now = Instant.now(clock);
    AuditContext ctx = AuditContextHolder.get();
    AuditLog log =
        buildAuditLog(
            org,
            branch,
            terminal,
            actor,
            ctx,
            now,
            new BatchItem(action, entityType, entityId, beforeJson, afterJson));
    return auditLogRepository.save(log);
  }

  @Override
  @Transactional
  public List<AuditLog> appendBatch(
      UUID orgId, UUID branchId, UUID terminalId, UUID actorStaffUserId, List<BatchItem> items) {
    if (items == null || items.isEmpty()) {
      return List.of();
    }
    Org org = orgService.require(orgId);
    Branch branch = branchId != null ? branchService.require(orgId, branchId) : null;
    Terminal terminal = terminalId != null ? terminalService.require(orgId, terminalId) : null;
    StaffUser actor =
        actorStaffUserId != null ? staffUserService.require(orgId, actorStaffUserId) : null;
    Instant now = Instant.now(clock);
    AuditContext ctx = AuditContextHolder.get();

    List<AuditLog> logs = new ArrayList<>(items.size());
    for (BatchItem item : items) {
      logs.add(buildAuditLog(org, branch, terminal, actor, ctx, now, item));
    }
    return auditLogRepository.saveAll(logs);
  }

  private AuditLog buildAuditLog(
      Org org,
      Branch branch,
      Terminal terminal,
      StaffUser actor,
      AuditContext ctx,
      Instant now,
      BatchItem item) {
    JsonNode redactedBefore = auditDiffService.toRedactedJson(item.beforeJson());
    JsonNode redactedAfter = auditDiffService.toRedactedJson(item.afterJson());
    List<AuditFieldChange> changes = auditDiffService.computeDiff(redactedBefore, redactedAfter);

    AuditLog log = new AuditLog();
    log.setOrg(org);
    log.setBranch(branch);
    log.setTerminal(terminal);
    log.setActorStaffUser(actor);
    log.setActorType(
        ctx != null && ctx.actorType() != null ? ctx.actorType() : AuditActorType.USER);
    log.setActorIamUserId(ctx != null ? ctx.actorIamUserId() : null);
    log.setActorDisplayName(
        actor != null ? actor.getUsername() : (ctx != null ? ctx.actorDisplayName() : null));
    log.setAction(item.action() != null ? item.action() : "");
    log.setModule(inferModule(item.entityType()));
    log.setEntityType(item.entityType() != null ? item.entityType() : "");
    log.setEntityId(item.entityId());
    log.setBeforeJson(redactedBefore);
    log.setAfterJson(redactedAfter);
    log.setChangesJson(auditDiffService.toChangesJsonNode(changes));
    log.setOutcome(AuditOutcome.SUCCESS);
    log.setIpAddress(ctx != null ? ctx.ipAddress() : null);
    log.setUserAgent(ctx != null ? ctx.userAgent() : null);
    log.setSessionId(ctx != null ? ctx.sessionId() : null);
    log.setRequestId(ctx != null ? ctx.requestId() : null);
    if (org.getAuditRetentionDays() > 0) {
      log.setRetentionUntil(now.plus(Duration.ofDays(org.getAuditRetentionDays())));
    }
    log.setCreatedAt(now);
    return log;
  }

  @Override
  @Transactional(readOnly = true)
  public AuditLog require(UUID orgId, UUID logId) {
    return auditLogRepository
        .findByIdAndOrgId(logId, orgId)
        .orElseThrow(
            () -> new NotFoundException("AUDIT_LOG_NOT_FOUND", "Audit log entry not found"));
  }

  @Override
  @Transactional(readOnly = true)
  public Page<AuditLog> list(UUID orgId, Pageable pageable) {
    orgService.require(orgId);
    return auditLogRepository.findAllByOrgId(orgId, pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public Page<AuditLog> listByBranch(UUID orgId, UUID branchId, Pageable pageable) {
    branchService.require(orgId, branchId);
    return auditLogRepository.findAllByOrgIdAndBranchId(orgId, branchId, pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public Page<AuditLog> search(AuditQueryFilter filter, Pageable pageable) {
    if (filter.orgId() != null) {
      orgService.require(filter.orgId());
    }
    return auditLogRepository.findAll(AuditLogSpecifications.withFilter(filter), pageable);
  }

  @Override
  @Transactional(readOnly = true)
  public List<AuditLog> searchForExport(AuditQueryFilter filter, int maxRows) {
    if (filter.orgId() != null) {
      orgService.require(filter.orgId());
    }
    Pageable limit =
        PageRequest.of(0, Math.min(Math.max(maxRows, 1), 10000), Sort.by("createdAt").descending());
    return auditLogRepository
        .findAll(AuditLogSpecifications.withFilter(filter), limit)
        .getContent();
  }

  @Override
  @Transactional(readOnly = true)
  public AuditSummary summarize(UUID orgId, UUID branchId, Instant from, Instant to) {
    orgService.require(orgId);
    Object[] row = auditLogRepository.summarizeByOrg(orgId, branchId, from, to);
    if (row != null && row.length > 0 && row[0] instanceof Object[] nested) {
      row = nested;
    }
    if (row == null || row.length < 6) {
      return new AuditSummary(0, 0, 0, 0, 0, 0);
    }
    return new AuditSummary(
        toLong(row[0]),
        toLong(row[1]),
        toLong(row[2]),
        toLong(row[3]),
        toLong(row[4]),
        toLong(row[5]));
  }

  private static long toLong(Object val) {
    return val instanceof Number n ? n.longValue() : 0L;
  }

  private static String inferModule(String entityType) {
    if (entityType == null) {
      return "GENERAL";
    }
    String upper = entityType.toUpperCase();
    if (upper.contains("SALE") || upper.contains("RECEIPT")) {
      return "SALES";
    }
    if (upper.contains("DAY_CLOSE") || upper.contains("SHIFT") || upper.contains("CASH")) {
      return "CASH";
    }
    if (upper.contains("STOCK") || upper.contains("GRN") || upper.contains("INVENTORY")) {
      return "INVENTORY";
    }
    if (upper.contains("ASSISTANT")) {
      return "ASSISTANT";
    }
    return "GENERAL";
  }
}
