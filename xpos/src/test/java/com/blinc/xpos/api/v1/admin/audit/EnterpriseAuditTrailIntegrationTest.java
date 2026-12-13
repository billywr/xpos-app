package com.blinc.xpos.api.v1.admin.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.blinc.xpos.AbstractIntegrationTest;
import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.AuditPermission;
import com.blinc.xpos.common.audit.AuditRedactionService;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.modules.auditvault.domain.AuditLog;
import com.blinc.xpos.modules.auditvault.repository.AuditLogRepository;
import com.blinc.xpos.modules.catalog.service.CategoryService;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.service.OrgService;
import com.blinc.xpos.modules.organization.service.StaffUserService;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@SpringBootTest
@AutoConfigureMockMvc
class EnterpriseAuditTrailIntegrationTest extends AbstractIntegrationTest {

  @Autowired private MockMvc mockMvc;
  @Autowired private OrgService orgService;
  @Autowired private StaffUserService staffUserService;
  @Autowired private CategoryService categoryService;
  @Autowired private EnterpriseAuditService enterpriseAuditService;
  @Autowired private AuditLogRepository auditLogRepository;
  @Autowired private JdbcTemplate jdbcTemplate;

  private static RequestPostProcessor adminJwt(String sub, String username) {
    return jwt()
        .jwt(
            j ->
                j.subject(sub)
                    .claim("preferred_username", username)
                    .claim("sid", "sess-" + sub)
                    .claim("realm_access", Map.of("roles", List.of("xpos-admin"))))
        .authorities(new SimpleGrantedAuthority("ROLE_xpos-admin"));
  }

  private static RequestPostProcessor operatorJwt(String sub, String username) {
    return jwt()
        .jwt(
            j ->
                j.subject(sub)
                    .claim("preferred_username", username)
                    .claim("sid", "sess-" + sub)
                    .claim("realm_access", Map.of("roles", List.of("xpos-operator"))))
        .authorities(new SimpleGrantedAuthority("ROLE_xpos-operator"));
  }

  @Test
  void shouldAuditCrudDiffsSessionSystemAndExportEvents() throws Exception {
    Org org = orgService.create("Audit Crud Org " + UUID.randomUUID());
    staffUserService.create(org.getId(), "iam-crud-admin", "alice.crud");

    var cat = categoryService.create(org.getId(), null, "Beverages", "RETAIL");
    categoryService.update(org.getId(), cat.getId(), null, "Cold Beverages", "RETAIL");

    mockMvc
        .perform(
            post("/api/v1/me/audit-session")
                .with(adminJwt("iam-crud-admin", "alice.crud"))
                .header("X-Forwarded-For", "192.168.10.55")
                .header("User-Agent", "XPOS-Test-Browser/1.0")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"orgId":"%s","action":"LOGIN","description":"User logged in"}
                    """
                        .formatted(org.getId())))
        .andExpect(status().isNoContent());

    enterpriseAuditService.record(
        AuditEventCommand.builder()
            .orgId(org.getId())
            .actorType(AuditActorType.SYSTEM)
            .actorDisplayName("nightly-job")
            .action(AuditAction.SYSTEM_JOB)
            .module(AuditModule.SYSTEM)
            .entityType("SYSTEM_TASK")
            .entityId(UUID.randomUUID())
            .resourceDisplayName("Nightly Task")
            .description("System job ran")
            .outcome(AuditOutcome.SUCCESS)
            .build());

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs", org.getId())
                .param("module", "CATALOG")
                .param("action", "UPDATE")
                .with(adminJwt("iam-crud-admin", "alice.crud")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content.length()").value(1))
        .andExpect(jsonPath("$.content[0].changes[0].field").value("name"))
        .andExpect(jsonPath("$.content[0].changes[0].previousValue").value("Beverages"))
        .andExpect(jsonPath("$.content[0].changes[0].newValue").value("Cold Beverages"));

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs/export", org.getId())
                .with(adminJwt("iam-crud-admin", "alice.crud")))
        .andExpect(status().isOk());

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs", org.getId())
                .param("module", "AUDIT")
                .param("action", "EXPORT")
                .with(adminJwt("iam-crud-admin", "alice.crud")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content.length()").value(1));
  }

  @Test
  void shouldEnforcePermissionsTenantIsolationAndSensitiveRedaction() throws Exception {
    Org orgA = orgService.create("Audit Sec Org A " + UUID.randomUUID());
    Org orgB = orgService.create("Audit Sec Org B " + UUID.randomUUID());
    StaffUser adminA = staffUserService.create(orgA.getId(), "iam-sec-a", "alice.sec");
    staffUserService.create(orgA.getId(), "iam-op-sec-a", "bob.sec");
    staffUserService.create(orgB.getId(), "iam-sec-b", "charlie.sec");

    enterpriseAuditService.record(
        AuditEventCommand.builder()
            .orgId(orgA.getId())
            .actorType(AuditActorType.SYSTEM)
            .actorDisplayName("sync-job")
            .action(AuditAction.CREATE)
            .module(AuditModule.MPESA)
            .entityType("MPESA_CONFIG")
            .entityId(UUID.randomUUID())
            .beforeState(Map.of("consumerSecret", "old-sec", "phone", "+254700111222"))
            .afterState(Map.of("consumerSecret", "new-sec", "phone", "+254700333444"))
            .outcome(AuditOutcome.SUCCESS)
            .build());

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs", orgA.getId())
                .with(operatorJwt("iam-op-sec-a", "bob.sec")))
        .andExpect(status().isForbidden());

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs", orgA.getId())
                .with(adminJwt("iam-sec-b", "charlie.sec")))
        .andExpect(status().isForbidden());

    List<AuditLog> logs =
        auditLogRepository.findAll().stream()
            .filter(
                l ->
                    l.getOrg() != null
                        && l.getOrg().getId().equals(orgA.getId())
                        && "MPESA_CONFIG".equals(l.getEntityType()))
            .toList();
    assertThat(logs).hasSize(1);
    UUID logId = logs.get(0).getId();

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs/{logId}", orgA.getId(), logId)
                .with(adminJwt("iam-sec-a", "alice.sec")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.afterJson.consumerSecret").value(AuditRedactionService.REDACTED))
        .andExpect(jsonPath("$.afterJson.phone").value(AuditRedactionService.REDACTED));

    mockMvc
        .perform(
            put("/api/v1/admin/orgs/{orgId}/audit-settings/permissions", orgA.getId())
                .with(adminJwt("iam-sec-a", "alice.sec"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"staffUserId":"%s","permission":"%s","granted":true}
                    """
                        .formatted(adminA.getId(), AuditPermission.VIEW_SENSITIVE_AUDIT_FIELDS)))
        .andExpect(status().isOk());

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs/{logId}", orgA.getId(), logId)
                .with(adminJwt("iam-sec-a", "alice.sec")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.afterJson.consumerSecret").value(AuditRedactionService.REDACTED))
        .andExpect(jsonPath("$.afterJson.phone").value("+254700333444"));
  }

  @Test
  void shouldEnforceImmutabilityPersistFailuresAndRespectDisableSetting() throws Exception {
    Org org = orgService.create("Audit Imm Org " + UUID.randomUUID());
    staffUserService.create(org.getId(), "iam-imm-admin", "alice.imm");
    staffUserService.create(org.getId(), "iam-dup-user", "dup.user");

    mockMvc
        .perform(
            post("/api/v1/admin/orgs/{orgId}/staff-users", org.getId())
                .with(adminJwt("iam-imm-admin", "alice.imm"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"iamUserId":"iam-dup-user","username":"dup.user"}
                    """))
        .andExpect(status().isConflict());

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs", org.getId())
                .param("outcome", "FAILURE")
                .with(adminJwt("iam-imm-admin", "alice.imm")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content.length()").value(Matchers.greaterThanOrEqualTo(1)));

    UUID anyLogId =
        auditLogRepository.findAll().stream()
            .filter(l -> l.getOrg() != null && l.getOrg().getId().equals(org.getId()))
            .findFirst()
            .orElseThrow()
            .getId();

    assertThatThrownBy(
            () ->
                jdbcTemplate.update(
                    "UPDATE audit_log SET description = 'tampered' WHERE id = ?", anyLogId))
        .isInstanceOf(DataAccessException.class);
    assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM audit_log WHERE id = ?", anyLogId))
        .isInstanceOf(DataAccessException.class);

    mockMvc
        .perform(
            put("/api/v1/admin/orgs/{orgId}/audit-settings", org.getId())
                .with(adminJwt("iam-imm-admin", "alice.imm"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"auditTrailEnabled":false,"auditRetentionDays":180}
                    """))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.auditTrailEnabled").value(false));

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/{orgId}/audit-logs", org.getId())
                .with(adminJwt("iam-imm-admin", "alice.imm")))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.code").value("AUDIT_TRAIL_DISABLED"));
  }
}
