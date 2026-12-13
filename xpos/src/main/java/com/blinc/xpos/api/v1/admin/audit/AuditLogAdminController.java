package com.blinc.xpos.api.v1.admin.audit;

import com.blinc.xpos.api.v1.admin.audit.dto.AuditLogResponse;
import com.blinc.xpos.api.v1.admin.audit.dto.AuditSummaryResponse;
import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditDiffService;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditFieldChange;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.AuditPermission;
import com.blinc.xpos.common.audit.AuditRedactionService;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.common.web.paging.PageRequestFactory;
import com.blinc.xpos.modules.auditvault.domain.AuditLog;
import com.blinc.xpos.modules.auditvault.service.AuditLogService;
import com.blinc.xpos.modules.auditvault.service.AuditQueryFilter;
import com.blinc.xpos.modules.auditvault.service.AuditSummary;
import com.blinc.xpos.modules.auditvault.service.impl.AuditAuthorizationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/orgs/{orgId}/audit-logs")
public class AuditLogAdminController {

  private final AuditLogService auditLogService;
  private final AuditAuthorizationService authorizationService;
  private final AuditDiffService diffService;
  private final AuditRedactionService redactionService;
  private final EnterpriseAuditService enterpriseAuditService;
  private final PageRequestFactory pageRequestFactory;
  private final ObjectMapper objectMapper;

  public AuditLogAdminController(
      AuditLogService auditLogService,
      AuditAuthorizationService authorizationService,
      AuditDiffService diffService,
      AuditRedactionService redactionService,
      EnterpriseAuditService enterpriseAuditService,
      PageRequestFactory pageRequestFactory,
      ObjectMapper objectMapper) {
    this.auditLogService = Objects.requireNonNull(auditLogService);
    this.authorizationService = Objects.requireNonNull(authorizationService);
    this.diffService = Objects.requireNonNull(diffService);
    this.redactionService = Objects.requireNonNull(redactionService);
    this.enterpriseAuditService = Objects.requireNonNull(enterpriseAuditService);
    this.pageRequestFactory = Objects.requireNonNull(pageRequestFactory);
    this.objectMapper = Objects.requireNonNull(objectMapper);
  }

  @GetMapping
  public Page<AuditLogResponse> list(
      @PathVariable UUID orgId,
      @RequestParam(required = false) UUID branchId,
      @RequestParam(required = false) UUID actorStaffUserId,
      @RequestParam(required = false) AuditActorType actorType,
      @RequestParam(required = false) String action,
      @RequestParam(required = false) String module,
      @RequestParam(required = false) String entityType,
      @RequestParam(required = false) UUID entityId,
      @RequestParam(required = false) AuditOutcome outcome,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) String ipAddress,
      @RequestParam(required = false) String search,
      Pageable pageable) {
    authorizationService.requireAuditTrailAccess(orgId, AuditPermission.VIEW_AUDIT_TRAIL);
    boolean includeSensitive =
        authorizationService.hasPermission(orgId, AuditPermission.VIEW_SENSITIVE_AUDIT_FIELDS);

    Pageable normalized = pageRequestFactory.normalize(pageable, Sort.by("createdAt").descending());
    AuditQueryFilter filter =
        AuditQueryFilter.builder()
            .orgId(orgId)
            .branchId(branchId)
            .actorStaffUserId(actorStaffUserId)
            .actorType(actorType)
            .action(action)
            .module(module)
            .entityType(entityType)
            .entityId(entityId)
            .outcome(outcome)
            .from(from)
            .to(to)
            .ipAddress(ipAddress)
            .search(search)
            .build();

    return auditLogService
        .search(filter, normalized)
        .map(entry -> toResponse(entry, includeSensitive, false));
  }

  @GetMapping("/summary")
  public AuditSummaryResponse summary(
      @PathVariable UUID orgId,
      @RequestParam(required = false) UUID branchId,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to) {
    authorizationService.requireAuditTrailAccess(orgId, AuditPermission.VIEW_AUDIT_TRAIL);
    AuditSummary summary = auditLogService.summarize(orgId, branchId, from, to);
    return new AuditSummaryResponse(
        summary.totalEvents(),
        summary.successCount(),
        summary.failureCount(),
        summary.deniedCount(),
        summary.partialSuccessCount(),
        summary.activeUsersCount());
  }

  @GetMapping("/{logId}")
  public AuditLogResponse get(@PathVariable UUID orgId, @PathVariable UUID logId) {
    authorizationService.requireAuditTrailAccess(orgId, AuditPermission.VIEW_AUDIT_EVENT_DETAILS);
    boolean includeSensitive =
        authorizationService.hasPermission(orgId, AuditPermission.VIEW_SENSITIVE_AUDIT_FIELDS);
    return toResponse(auditLogService.require(orgId, logId), includeSensitive, true);
  }

  @GetMapping("/export")
  public ResponseEntity<byte[]> exportCsv(
      @PathVariable UUID orgId,
      @RequestParam(required = false) UUID branchId,
      @RequestParam(required = false) UUID actorStaffUserId,
      @RequestParam(required = false) AuditActorType actorType,
      @RequestParam(required = false) String action,
      @RequestParam(required = false) String module,
      @RequestParam(required = false) String entityType,
      @RequestParam(required = false) UUID entityId,
      @RequestParam(required = false) AuditOutcome outcome,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) String ipAddress,
      @RequestParam(required = false) String search) {
    authorizationService.requireAuditTrailAccess(orgId, AuditPermission.EXPORT_AUDIT_TRAIL);
    boolean includeSensitive =
        authorizationService.hasPermission(orgId, AuditPermission.VIEW_SENSITIVE_AUDIT_FIELDS);

    AuditQueryFilter filter =
        AuditQueryFilter.builder()
            .orgId(orgId)
            .branchId(branchId)
            .actorStaffUserId(actorStaffUserId)
            .actorType(actorType)
            .action(action)
            .module(module)
            .entityType(entityType)
            .entityId(entityId)
            .outcome(outcome)
            .from(from)
            .to(to)
            .ipAddress(ipAddress)
            .search(search)
            .build();

    List<AuditLog> rows = auditLogService.searchForExport(filter, 5000);

    enterpriseAuditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .branchId(branchId)
            .action(AuditAction.EXPORT)
            .module(AuditModule.AUDIT)
            .entityType("AUDIT_LOG")
            .resourceDisplayName("Audit trail CSV export")
            .description("Exported " + rows.size() + " audit trail records to CSV")
            .outcome(AuditOutcome.SUCCESS)
            .metadata(
                Map.of(
                    "exportedCount",
                    rows.size(),
                    "actionFilter",
                    action != null ? action : "",
                    "moduleFilter",
                    module != null ? module : "",
                    "outcomeFilter",
                    outcome != null ? outcome.name() : ""))
            .build());

    StringBuilder csv = new StringBuilder();
    csv.append('\uFEFF'); // UTF-8 BOM for Excel compatibility
    csv.append(
        "Timestamp (UTC),Actor,Actor Type,Action,Module,Entity Type,Resource,Description,"
            + "Outcome,Failure Reason,IP Address,Request ID,Changes\n");
    for (AuditLog a : rows) {
      List<AuditFieldChange> changes = diffService.fromChangesJsonNode(a.getChangesJson());
      if (!includeSensitive) {
        changes = redactionService.maskChangesForUnprivilegedView(changes);
      }
      String changesSummary =
          changes.stream()
              .map(c -> c.field() + ": " + c.previousValue() + " -> " + c.newValue())
              .reduce((x, y) -> x + "; " + y)
              .orElse("");
      csv.append(csvCell(a.getCreatedAt() != null ? a.getCreatedAt().toString() : ""))
          .append(',')
          .append(csvCell(a.getActorDisplayName()))
          .append(',')
          .append(csvCell(a.getActorType() != null ? a.getActorType().name() : ""))
          .append(',')
          .append(csvCell(a.getAction()))
          .append(',')
          .append(csvCell(a.getModule()))
          .append(',')
          .append(csvCell(a.getEntityType()))
          .append(',')
          .append(csvCell(a.getResourceDisplayName()))
          .append(',')
          .append(csvCell(a.getDescription()))
          .append(',')
          .append(csvCell(a.getOutcome() != null ? a.getOutcome().name() : ""))
          .append(',')
          .append(csvCell(a.getFailureReason()))
          .append(',')
          .append(csvCell(a.getIpAddress()))
          .append(',')
          .append(csvCell(a.getRequestId()))
          .append(',')
          .append(csvCell(changesSummary))
          .append('\n');
    }

    byte[] bytes = csv.toString().getBytes(StandardCharsets.UTF_8);
    return ResponseEntity.ok()
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"audit-trail.csv\"")
        .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
        .body(bytes);
  }

  private AuditLogResponse toResponse(
      AuditLog a, boolean includeSensitive, boolean includeFullPayloads) {
    JsonNode beforeJson = null;
    JsonNode afterJson = null;
    List<AuditFieldChange> changes = diffService.fromChangesJsonNode(a.getChangesJson());
    if (!includeSensitive) {
      changes = redactionService.maskChangesForUnprivilegedView(changes);
    }
    if (includeFullPayloads) {
      beforeJson =
          includeSensitive
              ? a.getBeforeJson()
              : redactionService.maskForUnprivilegedView(a.getBeforeJson());
      afterJson =
          includeSensitive
              ? a.getAfterJson()
              : redactionService.maskForUnprivilegedView(a.getAfterJson());
    }

    return new AuditLogResponse(
        a.getId(),
        a.getOrg() != null ? a.getOrg().getId() : null,
        a.getBranch() != null ? a.getBranch().getId() : null,
        a.getTerminal() != null ? a.getTerminal().getId() : null,
        a.getActorStaffUser() != null ? a.getActorStaffUser().getId() : null,
        a.getAction(),
        a.getEntityType(),
        a.getEntityId(),
        toPlainJson(beforeJson),
        toPlainJson(afterJson),
        a.getCreatedAt(),
        a.getActorType(),
        a.getActorIamUserId(),
        a.getActorDisplayName(),
        a.getModule(),
        a.getResourceDisplayName(),
        a.getDescription(),
        changes,
        a.getOutcome(),
        a.getFailureReason(),
        a.getIpAddress(),
        includeFullPayloads ? a.getUserAgent() : null,
        includeFullPayloads ? a.getSessionId() : null,
        a.getRequestId(),
        includeFullPayloads ? toPlainJson(a.getMetadataJson()) : null,
        a.getRetentionUntil());
  }

  private Object toPlainJson(JsonNode node) {
    if (node == null || node.isNull()) {
      return null;
    }
    return objectMapper.convertValue(node, Object.class);
  }

  private static String csvCell(String value) {
    if (value == null) {
      return "\"\"";
    }
    String safe = value.replace("\r", " ").replace("\n", " ");
    // Neutralize CSV/Excel formula injection
    if (!safe.isEmpty()
        && (safe.charAt(0) == '='
            || safe.charAt(0) == '+'
            || safe.charAt(0) == '-'
            || safe.charAt(0) == '@')) {
      safe = "'" + safe;
    }
    return "\"" + safe.replace("\"", "\"\"") + "\"";
  }
}
