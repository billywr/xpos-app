package com.blinc.xpos.modules.ledger.service.impl;

import com.blinc.xpos.common.constants.enums.CashMovementType;
import com.blinc.xpos.common.constants.enums.DebitCredit;
import com.blinc.xpos.common.constants.enums.SourceType;
import com.blinc.xpos.modules.cash.domain.CashMovement;
import com.blinc.xpos.modules.ledger.domain.LedgerAccount;
import com.blinc.xpos.modules.ledger.domain.LedgerEntry;
import com.blinc.xpos.modules.ledger.domain.PostingRule;
import com.blinc.xpos.modules.ledger.repository.LedgerEntryRepository;
import com.blinc.xpos.modules.ledger.repository.PostingRuleRepository;
import com.blinc.xpos.modules.ledger.service.LedgerAccountService;
import com.blinc.xpos.modules.ledger.service.LedgerPostingService;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.sales.domain.Sale;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LedgerPostingServiceImpl implements LedgerPostingService {

  /** Event type for posting rule when a sale is completed. */
  public static final String EVENT_SALE_COMPLETE = "SALE_COMPLETE";

  /** Event type for cash paid in (till increase). */
  public static final String EVENT_CASH_PAID_IN = "CASH_PAID_IN";

  /** Event type for cash paid out (till decrease). */
  public static final String EVENT_CASH_PAID_OUT = "CASH_PAID_OUT";

  /** Event type for petty cash. */
  public static final String EVENT_CASH_PETTY_CASH = "CASH_PETTY_CASH";

  /** Event type for float add. */
  public static final String EVENT_CASH_FLOAT_ADD = "CASH_FLOAT_ADD";

  private static final String DEFAULT_CURRENCY = "KES";

  private final PostingRuleRepository postingRuleRepository;
  private final LedgerAccountService ledgerAccountService;
  private final LedgerEntryRepository ledgerEntryRepository;

  public LedgerPostingServiceImpl(
      PostingRuleRepository postingRuleRepository,
      LedgerAccountService ledgerAccountService,
      LedgerEntryRepository ledgerEntryRepository) {
    this.postingRuleRepository = Objects.requireNonNull(postingRuleRepository);
    this.ledgerAccountService = Objects.requireNonNull(ledgerAccountService);
    this.ledgerEntryRepository = Objects.requireNonNull(ledgerEntryRepository);
  }

  @Override
  @Transactional
  public void postSaleComplete(UUID orgId, Sale sale) {
    Objects.requireNonNull(orgId, "orgId");
    Objects.requireNonNull(sale, "sale");
    postSaleCompleteBatch(orgId, List.of(sale));
  }

  @Override
  @Transactional
  public void postSaleCompleteBatch(UUID orgId, List<Sale> sales) {
    Objects.requireNonNull(orgId, "orgId");
    if (sales == null || sales.isEmpty()) {
      return;
    }
    List<Sale> postable =
        sales.stream()
            .filter(s -> s.getTotal() != null && s.getTotal().compareTo(BigDecimal.ZERO) > 0)
            .toList();
    if (postable.isEmpty()) {
      return;
    }
    Optional<PostingRule> ruleOpt =
        postingRuleRepository.findActiveByOrgIdAndEventType(orgId, EVENT_SALE_COMPLETE);
    if (ruleOpt.isEmpty()) {
      return;
    }
    PostingRule rule = ruleOpt.get();
    LedgerAccount debitAccount =
        ledgerAccountService.requireByCode(orgId, rule.getDebitAccountCode());
    LedgerAccount creditAccount =
        ledgerAccountService.requireByCode(orgId, rule.getCreditAccountCode());

    List<LedgerEntry> entries = new ArrayList<>(postable.size() * 2);
    for (Sale sale : postable) {
      Branch branch = sale.getBranch();
      Instant when = sale.getCompletedAt() != null ? sale.getCompletedAt() : Instant.now();
      LocalDate businessDate =
          sale.getBusinessDate() != null
              ? sale.getBusinessDate()
              : when.atZone(ZoneId.of(branch.getTimezone())).toLocalDate();
      String currency = resolveCurrency(branch);
      BigDecimal amount = sale.getTotal();
      entries.add(
          buildEntry(
              branch,
              businessDate,
              SourceType.SALE,
              sale.getId(),
              debitAccount,
              DebitCredit.DEBIT,
              amount,
              currency,
              when));
      entries.add(
          buildEntry(
              branch,
              businessDate,
              SourceType.SALE,
              sale.getId(),
              creditAccount,
              DebitCredit.CREDIT,
              amount,
              currency,
              when));
    }
    ledgerEntryRepository.saveAll(entries);
  }

  @Override
  @Transactional
  public void postCashMovement(UUID orgId, CashMovement movement) {
    Objects.requireNonNull(orgId, "orgId");
    Objects.requireNonNull(movement, "movement");
    BigDecimal amount = movement.getAmount();
    if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
      return;
    }
    String eventType = eventTypeForCashMovement(movement.getType());
    if (eventType == null) {
      return;
    }
    post(
        orgId,
        movement.getBranch(),
        eventType,
        SourceType.CASH_MOVEMENT,
        movement.getId(),
        amount,
        movement.getCreatedAt(),
        null);
  }

  /**
   * Looks up active posting rule for event type; if present, creates one debit and one credit
   * ledger entry. Uses branch timezone for business date and branch currency (or KES). Caller may
   * pass a non-null {@code businessDateOverride} (e.g. for backdated historical sales) to bypass
   * the timezone derivation.
   */
  private void post(
      UUID orgId,
      Branch branch,
      String eventType,
      SourceType sourceType,
      UUID sourceId,
      BigDecimal amount,
      Instant when,
      LocalDate businessDateOverride) {
    Optional<PostingRule> ruleOpt =
        postingRuleRepository.findActiveByOrgIdAndEventType(orgId, eventType);
    if (ruleOpt.isEmpty()) {
      return;
    }
    PostingRule rule = ruleOpt.get();
    LocalDate businessDate =
        businessDateOverride != null
            ? businessDateOverride
            : when.atZone(ZoneId.of(branch.getTimezone())).toLocalDate();
    String currency = resolveCurrency(branch);

    LedgerAccount debitAccount =
        ledgerAccountService.requireByCode(orgId, rule.getDebitAccountCode());
    LedgerAccount creditAccount =
        ledgerAccountService.requireByCode(orgId, rule.getCreditAccountCode());

    ledgerEntryRepository.saveAll(
        List.of(
            buildEntry(
                branch,
                businessDate,
                sourceType,
                sourceId,
                debitAccount,
                DebitCredit.DEBIT,
                amount,
                currency,
                when),
            buildEntry(
                branch,
                businessDate,
                sourceType,
                sourceId,
                creditAccount,
                DebitCredit.CREDIT,
                amount,
                currency,
                when)));
  }

  private static String resolveCurrency(Branch branch) {
    return branch.getCurrency() != null && !branch.getCurrency().isBlank()
        ? branch.getCurrency()
        : DEFAULT_CURRENCY;
  }

  private static LedgerEntry buildEntry(
      Branch branch,
      LocalDate businessDate,
      SourceType sourceType,
      UUID sourceId,
      LedgerAccount account,
      DebitCredit direction,
      BigDecimal amount,
      String currency,
      Instant createdAt) {
    LedgerEntry entry = new LedgerEntry();
    entry.setOrg(branch.getOrg());
    entry.setBranch(branch);
    entry.setBusinessDate(businessDate);
    entry.setSourceType(sourceType);
    entry.setSourceId(sourceId);
    entry.setAccount(account);
    entry.setDirection(direction);
    entry.setAmount(amount);
    entry.setCurrency(currency);
    entry.setCreatedAt(createdAt);
    return entry;
  }

  private static String eventTypeForCashMovement(CashMovementType type) {
    if (type == null) {
      return null;
    }
    if (type == CashMovementType.PAID_IN) {
      return EVENT_CASH_PAID_IN;
    } else if (type == CashMovementType.PAID_OUT) {
      return EVENT_CASH_PAID_OUT;
    } else if (type == CashMovementType.PETTY_CASH) {
      return EVENT_CASH_PETTY_CASH;
    } else {
      return EVENT_CASH_FLOAT_ADD;
    }
  }
}
