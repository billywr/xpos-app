package com.blinc.xpos.modules.auditvault.domain;

import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.domain.Terminal;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Immutable
@Table(name = "audit_log")
@Getter
@Setter
@NoArgsConstructor
public class AuditLog {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(name = "id", nullable = false, updatable = false)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "org_id")
  private Org org;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "branch_id")
  private Branch branch;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "terminal_id")
  private Terminal terminal;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "actor_staff_user_id")
  private StaffUser actorStaffUser;

  @Enumerated(EnumType.STRING)
  @JdbcTypeCode(SqlTypes.VARCHAR)
  @Column(name = "actor_type", nullable = false, length = 20)
  private AuditActorType actorType = AuditActorType.USER;

  @Column(name = "actor_iam_user_id", length = 128)
  private String actorIamUserId;

  @Column(name = "actor_display_name", length = 255)
  private String actorDisplayName;

  @Column(name = "action", nullable = false)
  private String action;

  @Column(name = "module", nullable = false, length = 64)
  private String module = "GENERAL";

  @Column(name = "entity_type", nullable = false)
  private String entityType;

  @Column(name = "entity_id")
  private UUID entityId;

  @Column(name = "resource_display_name", length = 255)
  private String resourceDisplayName;

  @Column(name = "description")
  private String description;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "before_json")
  private JsonNode beforeJson;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "after_json")
  private JsonNode afterJson;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "changes_json")
  private JsonNode changesJson;

  @Enumerated(EnumType.STRING)
  @JdbcTypeCode(SqlTypes.VARCHAR)
  @Column(name = "outcome", nullable = false, length = 24)
  private AuditOutcome outcome = AuditOutcome.SUCCESS;

  @Column(name = "failure_reason")
  private String failureReason;

  @Column(name = "ip_address", length = 64)
  private String ipAddress;

  @Column(name = "user_agent", length = 512)
  private String userAgent;

  @Column(name = "session_id", length = 128)
  private String sessionId;

  @Column(name = "request_id", length = 128)
  private String requestId;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "metadata_json")
  private JsonNode metadataJson;

  @Column(name = "retention_until")
  private Instant retentionUntil;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;
}
