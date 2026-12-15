package com.blinc.xpos.modules.inventory.repository;

import com.blinc.xpos.modules.inventory.domain.GrnLine;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface GrnLineRepository extends JpaRepository<GrnLine, UUID> {

  @Query(
      """
      select l from GrnLine l
      join fetch l.item
      left join fetch l.uom
      where l.grn.id = :grnId
      order by l.createdAt
      """)
  List<GrnLine> findByGrnIdOrderByCreatedAt(@Param("grnId") UUID grnId);

  @Query(
      """
      select l from GrnLine l
      join fetch l.grn
      join fetch l.item
      left join fetch l.uom
      where l.grn.id in :grnIds
      order by l.createdAt
      """)
  List<GrnLine> findByGrnIdInOrderByCreatedAt(@Param("grnIds") Collection<UUID> grnIds);

  /**
   * Distinct unit costs for an item in the org on GRNs other than {@code excludeGrnId}. When {@code
   * excludeGrnId} is null, includes all GRNs.
   */
  @Query(
      """
      select distinct l.receivedUnitCost from GrnLine l
      join l.grn g
      join l.item i
      where g.org.id = :orgId and l.item.id = :itemId
      and i.active = true
      and g.active = true
      and (:excludeGrnId is null or g.id <> :excludeGrnId)
      """)
  List<BigDecimal> findDistinctReceivedUnitCostsByOrgAndItemExcludingGrn(
      @Param("orgId") UUID orgId,
      @Param("itemId") UUID itemId,
      @Param("excludeGrnId") UUID excludeGrnId);

  /**
   * Batch query of distinct (itemId, receivedUnitCost) pairs across multiple items in an org,
   * excluding {@code excludeGrnId} when non-null.
   */
  @Query(
      """
      select distinct l.item.id, l.receivedUnitCost from GrnLine l
      join l.grn g
      join l.item i
      where g.org.id = :orgId and l.item.id in :itemIds
      and i.active = true
      and g.active = true
      and (:excludeGrnId is null or g.id <> :excludeGrnId)
      """)
  List<Object[]> findDistinctUnitCostRowsByOrgAndItemIdsExcludingGrn(
      @Param("orgId") UUID orgId,
      @Param("itemIds") Collection<UUID> itemIds,
      @Param("excludeGrnId") UUID excludeGrnId);

  /**
   * Sum of current GRN line quantities per item for active receipts whose {@code receivedAt} falls
   * in the branch business day window (standard stock count "Added").
   */
  @Query(
      """
      select l.item.id, sum(l.qty) from GrnLine l
      join l.grn g
      where g.org.id = :orgId and g.branch.id = :branchId
        and g.active = true
        and g.receivedAt >= :dayStart and g.receivedAt < :dayEnd
      group by l.item.id
      """)
  List<Object[]> sumLineQtyByItemIdForBranchAndGrnReceivedAtRange(
      @Param("orgId") UUID orgId,
      @Param("branchId") UUID branchId,
      @Param("dayStart") Instant dayStart,
      @Param("dayEnd") Instant dayEnd);

  /**
   * GRN line qty per item with line {@code createdAt} for a branch business day (carry-forward
   * late-added after last save; line time avoids header {@code receivedAt} bumps on same-day
   * merge).
   */
  @Query(
      """
      select l.item.id, l.createdAt, l.qty from GrnLine l
      join l.grn g
      where g.org.id = :orgId and g.branch.id = :branchId
        and g.active = true
        and g.receivedAt >= :dayStart and g.receivedAt < :dayEnd
      """)
  List<Object[]> findGrnLineQtyWithReceivedAtByBranchAndDayRange(
      @Param("orgId") UUID orgId,
      @Param("branchId") UUID branchId,
      @Param("dayStart") Instant dayStart,
      @Param("dayEnd") Instant dayEnd);

  /**
   * Batch GRN lines with line {@code createdAt} and header {@code receivedAt} for a range of dates.
   */
  @Query(
      """
      select l.item.id, l.createdAt, l.qty, g.receivedAt from GrnLine l
      join l.grn g
      where g.org.id = :orgId and g.branch.id = :branchId
        and g.active = true
        and g.receivedAt >= :start and g.receivedAt < :end
      """)
  List<Object[]> findGrnLineQtyWithReceivedAtAndDateByBranchAndRange(
      @Param("orgId") UUID orgId,
      @Param("branchId") UUID branchId,
      @Param("start") Instant start,
      @Param("end") Instant end);
}
