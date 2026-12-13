package com.blinc.xpos.modules.auditvault.repository;

import com.blinc.xpos.common.audit.AuditPermission;
import com.blinc.xpos.modules.auditvault.domain.StaffPermission;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface StaffPermissionRepository extends JpaRepository<StaffPermission, UUID> {

  @Query(
      """
      select sp from StaffPermission sp
      where sp.org.id = :orgId
        and sp.staffUser.id = :staffUserId
        and sp.permission = :permission
      """)
  Optional<StaffPermission> findByOrgIdAndStaffUserIdAndPermission(
      @Param("orgId") UUID orgId,
      @Param("staffUserId") UUID staffUserId,
      @Param("permission") AuditPermission permission);

  @Query(
      """
      select sp from StaffPermission sp
      join fetch sp.staffUser su
      where sp.org.id = :orgId
      order by su.username asc, sp.permission asc
      """)
  List<StaffPermission> findAllByOrgIdWithStaff(@Param("orgId") UUID orgId);

  @Query(
      """
      select sp from StaffPermission sp
      where sp.org.id = :orgId and sp.staffUser.id = :staffUserId
      """)
  List<StaffPermission> findAllByOrgIdAndStaffUserId(
      @Param("orgId") UUID orgId, @Param("staffUserId") UUID staffUserId);
}
