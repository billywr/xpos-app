package com.blinc.xpos.api.v1.me;

import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/me/audit-session")
public class AuthAuditController {

  private static final Set<AuditAction> ALLOWED_SESSION_ACTIONS =
      Set.of(
          AuditAction.LOGIN,
          AuditAction.LOGOUT,
          AuditAction.SESSION_EXPIRED,
          AuditAction.SESSION_TERMINATED,
          AuditAction.TOKEN_RENEWED);

  private final EnterpriseAuditService enterpriseAuditService;

  public AuthAuditController(EnterpriseAuditService enterpriseAuditService) {
    this.enterpriseAuditService = Objects.requireNonNull(enterpriseAuditService);
  }

  public record SessionAuditRequest(
      UUID orgId,
      UUID branchId,
      @NotNull AuditAction action,
      String description,
      Map<String, Object> metadata) {}

  @PostMapping
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void recordSessionEvent(@Valid @RequestBody SessionAuditRequest request) {
    if (!ALLOWED_SESSION_ACTIONS.contains(request.action())) {
      return;
    }
    enterpriseAuditService.record(
        AuditEventCommand.builder()
            .orgId(request.orgId())
            .branchId(request.branchId())
            .actorType(AuditActorType.USER)
            .action(request.action())
            .module(AuditModule.AUTH)
            .entityType("SESSION")
            .resourceDisplayName(request.action().name())
            .description(
                request.description() != null && !request.description().isBlank()
                    ? request.description()
                    : "User session event: " + request.action().name())
            .outcome(AuditOutcome.SUCCESS)
            .metadata(request.metadata())
            .build());
  }
}
