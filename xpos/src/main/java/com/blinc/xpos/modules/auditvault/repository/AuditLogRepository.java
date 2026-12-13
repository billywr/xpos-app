package com.blinc.xpos.modules.auditvault.repository;

import com.blinc.xpos.modules.auditvault.domain.AuditLog;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditLogRepository
    extends JpaRepository<AuditLog, UUID>, JpaSpecificationExecutor<AuditLog> {

  @EntityGraph(attributePaths = {"org", "branch", "terminal", "actorStaffUser"})
  @Override
  Page<AuditLog> findAll(Specification<AuditLog> spec, Pageable pageable);

  @Query(
      """
      select a from AuditLog a
      left join fetch a.org
      left join fetch a.branch
      left join fetch a.terminal
      left join fetch a.actorStaffUser
      where a.id = :id and a.org.id = :orgId
      """)
  Optional<AuditLog> findByIdAndOrgId(@Param("id") UUID id, @Param("orgId") UUID orgId);

  @Query(
      """
      select a from AuditLog a
      where a.org.id = :orgId
      order by a.createdAt desc
      """)
  Page<AuditLog> findAllByOrgId(@Param("orgId") UUID orgId, Pageable pageable);

  @Query(
      """
      select a from AuditLog a
      where a.org.id = :orgId and a.branch.id = :branchId
      order by a.createdAt desc
      """)
  Page<AuditLog> findAllByOrgIdAndBranchId(
      @Param("orgId") UUID orgId, @Param("branchId") UUID branchId, Pageable pageable);

  @Query(
      """
      select
        count(a),
        coalesce(sum(case when a.outcome = com.blinc.xpos.common.audit.AuditOutcome.SUCCESS then 1 else 0 end), 0),
        coalesce(sum(case when a.outcome = com.blinc.xpos.common.audit.AuditOutcome.FAILURE then 1 else 0 end), 0),
        coalesce(sum(case when a.outcome = com.blinc.xpos.common.audit.AuditOutcome.DENIED then 1 else 0 end), 0),
        coalesce(sum(case when a.outcome = com.blinc.xpos.common.audit.AuditOutcome.PARTIAL_SUCCESS then 1 else 0 end), 0),
        count(distinct case when a.actorType = com.blinc.xpos.common.audit.AuditActorType.USER
          then coalesce(a.actorIamUserId, a.actorDisplayName) else null end)
      from AuditLog a
      where a.org.id = :orgId
        and (:branchId is null or a.branch.id = :branchId)
        and (:from is null or a.createdAt >= :from)
        and (:to is null or a.createdAt <= :to)
      """)
  Object[] summarizeByOrg(
      @Param("orgId") UUID orgId,
      @Param("branchId") UUID branchId,
      @Param("from") Instant from,
      @Param("to") Instant to);
}
