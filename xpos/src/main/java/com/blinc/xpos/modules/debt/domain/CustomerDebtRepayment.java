package com.blinc.xpos.modules.debt.domain;

import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Customer;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Immutable;

/** Append-only ledger entry recording each debt repayment allocation and before/after totals. */
@Entity
@Immutable
@Table(name = "customer_debt_repayment")
@Getter
@Setter
@NoArgsConstructor
public class CustomerDebtRepayment {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(name = "id", nullable = false, updatable = false)
  private UUID id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "org_id", nullable = false)
  private Org org;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "branch_id", nullable = false)
  private Branch branch;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "customer_id", nullable = false)
  private Customer customer;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "debt_id", nullable = false)
  private CustomerDebt debt;

  @Column(name = "payment_batch_id", nullable = false)
  private UUID paymentBatchId;

  @Column(name = "settlement_mode", nullable = false)
  private String settlementMode;

  @Column(name = "payment_amount", nullable = false)
  private BigDecimal paymentAmount;

  @Column(name = "debt_balance_before", nullable = false)
  private BigDecimal debtBalanceBefore;

  @Column(name = "debt_balance_after", nullable = false)
  private BigDecimal debtBalanceAfter;

  @Column(name = "customer_total_before", nullable = false)
  private BigDecimal customerTotalBefore;

  @Column(name = "customer_total_after", nullable = false)
  private BigDecimal customerTotalAfter;

  @Column(name = "currency", nullable = false)
  private String currency;

  @Column(name = "paid_at", nullable = false)
  private Instant paidAt;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "recorded_by", nullable = false)
  private StaffUser recordedBy;

  @Column(name = "notes")
  private String notes;
}
