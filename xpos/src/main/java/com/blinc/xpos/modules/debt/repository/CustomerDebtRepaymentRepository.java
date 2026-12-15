package com.blinc.xpos.modules.debt.repository;

import com.blinc.xpos.modules.debt.domain.CustomerDebtRepayment;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CustomerDebtRepaymentRepository
    extends JpaRepository<CustomerDebtRepayment, UUID> {

  @Query(
      """
      select r from CustomerDebtRepayment r
      join fetch r.customer
      join fetch r.debt
      join fetch r.recordedBy
      where r.org.id = :orgId and r.branch.id = :branchId and r.debt.id = :debtId
      order by r.paidAt desc, r.id desc
      """)
  List<CustomerDebtRepayment> findAllByOrgIdAndBranchIdAndDebtIdOrderByPaidAtDesc(
      @Param("orgId") UUID orgId, @Param("branchId") UUID branchId, @Param("debtId") UUID debtId);

  @Query(
      """
      select r from CustomerDebtRepayment r
      join fetch r.customer c
      join fetch r.debt
      join fetch r.recordedBy
      where r.org.id = :orgId and r.branch.id = :branchId
        and lower(trim(c.name)) = lower(trim(:customerName))
      order by r.paidAt desc, r.id desc
      """)
  List<CustomerDebtRepayment> findAllByOrgIdAndBranchIdAndCustomerNameOrderByPaidAtDesc(
      @Param("orgId") UUID orgId,
      @Param("branchId") UUID branchId,
      @Param("customerName") String customerName);

  @Query(
      """
      select r from CustomerDebtRepayment r
      join fetch r.customer c
      join fetch r.debt
      join fetch r.recordedBy
      where r.org.id = :orgId and r.branch.id = :branchId
        and lower(trim(c.name)) = lower(trim(:customerName))
        and r.paidAt >= :fromTs and r.paidAt < :toTs
      order by r.paidAt desc, r.id desc
      """)
  List<CustomerDebtRepayment>
      findAllByOrgIdAndBranchIdAndCustomerNameAndPaidAtBetweenOrderByPaidAtDesc(
          @Param("orgId") UUID orgId,
          @Param("branchId") UUID branchId,
          @Param("customerName") String customerName,
          @Param("fromTs") Instant fromTs,
          @Param("toTs") Instant toTs);

  @Query(
      """
      select r from CustomerDebtRepayment r
      join fetch r.customer
      join fetch r.debt
      join fetch r.recordedBy
      where r.org.id = :orgId and r.branch.id = :branchId
      order by r.paidAt desc, r.id desc
      """)
  List<CustomerDebtRepayment> findAllByOrgIdAndBranchIdOrderByPaidAtDesc(
      @Param("orgId") UUID orgId, @Param("branchId") UUID branchId);

  @Query(
      """
      select r from CustomerDebtRepayment r
      join fetch r.customer
      join fetch r.debt
      join fetch r.recordedBy
      where r.org.id = :orgId and r.branch.id = :branchId
        and r.paidAt >= :fromTs and r.paidAt < :toTs
      order by r.paidAt desc, r.id desc
      """)
  List<CustomerDebtRepayment> findAllByOrgIdAndBranchIdAndPaidAtBetweenOrderByPaidAtDesc(
      @Param("orgId") UUID orgId,
      @Param("branchId") UUID branchId,
      @Param("fromTs") Instant fromTs,
      @Param("toTs") Instant toTs);
}
