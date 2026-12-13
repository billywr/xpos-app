package com.blinc.xpos.common.audit;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Helper to record denied and failed HTTP operations in an independent transaction. */
@Component
public class AuditFailureHelper {

  private static final Pattern ORG_PATH_PATTERN =
      Pattern.compile(
          "/orgs/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})");
  private static final Set<String> MUTATING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");

  private final EnterpriseAuditService enterpriseAuditService;

  public AuditFailureHelper(EnterpriseAuditService enterpriseAuditService) {
    this.enterpriseAuditService = Objects.requireNonNull(enterpriseAuditService);
  }

  public void recordHttpFailure(
      HttpServletRequest request, HttpStatus status, String code, String message) {
    if (request == null) {
      return;
    }
    String method = request.getMethod();
    String uri = request.getRequestURI();

    boolean isSecurityOutcome = status == HttpStatus.FORBIDDEN || status == HttpStatus.UNAUTHORIZED;
    boolean isMutatingFailure = MUTATING_METHODS.contains(method) && status.isError();

    if (!isSecurityOutcome && !isMutatingFailure) {
      return;
    }

    // Avoid infinite recursion if audit endpoint itself fails
    if (uri != null && uri.contains("/audit-logs") && status.is5xxServerError()) {
      return;
    }

    UUID orgId = extractOrgId(uri);
    AuditOutcome outcome = isSecurityOutcome ? AuditOutcome.DENIED : AuditOutcome.FAILURE;
    AuditAction action =
        status == HttpStatus.FORBIDDEN
            ? AuditAction.ACCESS_DENIED
            : (status == HttpStatus.UNAUTHORIZED
                ? AuditAction.LOGIN_FAILED
                : inferActionFromMethod(method));

    enterpriseAuditService.recordDetached(
        AuditEventCommand.builder()
            .orgId(orgId)
            .action(action)
            .module(inferModuleFromUri(uri))
            .entityType("HTTP_REQUEST")
            .resourceDisplayName(method + " " + uri)
            .description("Operation " + outcome.name().toLowerCase() + ": " + method + " " + uri)
            .outcome(outcome)
            .failureReason(code + ": " + message)
            .metadata(
                Map.of(
                    "httpStatus",
                    status.value(),
                    "errorCode",
                    code != null ? code : "",
                    "method",
                    method != null ? method : "",
                    "uri",
                    uri != null ? uri : ""))
            .build());
  }

  private static UUID extractOrgId(String uri) {
    if (uri == null) {
      return null;
    }
    Matcher m = ORG_PATH_PATTERN.matcher(uri);
    if (m.find()) {
      try {
        return UUID.fromString(m.group(1));
      } catch (IllegalArgumentException ignored) {
        return null;
      }
    }
    return null;
  }

  private static AuditAction inferActionFromMethod(String method) {
    if ("POST".equalsIgnoreCase(method)) {
      return AuditAction.CREATE;
    }
    if ("PUT".equalsIgnoreCase(method) || "PATCH".equalsIgnoreCase(method)) {
      return AuditAction.UPDATE;
    }
    if ("DELETE".equalsIgnoreCase(method)) {
      return AuditAction.DELETE;
    }
    return AuditAction.READ;
  }

  private static AuditModule inferModuleFromUri(String uri) {
    if (uri == null) {
      return AuditModule.SYSTEM;
    }
    if (uri.contains("/audit")) {
      return AuditModule.AUDIT;
    }
    if (uri.contains("/staff")
        || uri.contains("/orgs")
        || uri.contains("/branches")
        || uri.contains("/terminals")
        || uri.contains("/devices")) {
      return AuditModule.ORGANIZATION;
    }
    if (uri.contains("/catalog") || uri.contains("/items") || uri.contains("/categories")) {
      return AuditModule.CATALOG;
    }
    if (uri.contains("/inventory")
        || uri.contains("/stock")
        || uri.contains("/grn")
        || uri.contains("/purchase-orders")
        || uri.contains("/suppliers")) {
      return AuditModule.INVENTORY;
    }
    if (uri.contains("/sales")
        || uri.contains("/receipts")
        || uri.contains("/tables")
        || uri.contains("/tender")) {
      return AuditModule.SALES;
    }
    if (uri.contains("/shifts")
        || uri.contains("/day-close")
        || uri.contains("/cash")
        || uri.contains("/expenses")) {
      return AuditModule.CASH;
    }
    if (uri.contains("/debts")) {
      return AuditModule.DEBT;
    }
    if (uri.contains("/mpesa")) {
      return AuditModule.MPESA;
    }
    if (uri.contains("/nav-visibility")) {
      return AuditModule.SETTINGS;
    }
    return AuditModule.SYSTEM;
  }
}
