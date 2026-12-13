package com.blinc.xpos.modules.pricing.service.impl;

import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.common.error.NotFoundException;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.service.BranchService;
import com.blinc.xpos.modules.organization.service.OrgService;
import com.blinc.xpos.modules.pricing.domain.PriceList;
import com.blinc.xpos.modules.pricing.repository.PriceListRepository;
import com.blinc.xpos.modules.pricing.service.PriceListService;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PriceListServiceImpl implements PriceListService {

  private final PriceListRepository priceListRepository;
  private final OrgService orgService;
  private final BranchService branchService;
  private final EnterpriseAuditService auditService;
  private final Clock clock;

  public PriceListServiceImpl(
      PriceListRepository priceListRepository,
      OrgService orgService,
      BranchService branchService,
      EnterpriseAuditService auditService,
      Clock clock) {
    this.priceListRepository = Objects.requireNonNull(priceListRepository, "priceListRepository");
    this.orgService = Objects.requireNonNull(orgService, "orgService");
    this.branchService = Objects.requireNonNull(branchService, "branchService");
    this.auditService = Objects.requireNonNull(auditService, "auditService");
    this.clock = Objects.requireNonNull(clock, "clock");
  }

  @Override
  @Transactional
  public PriceList create(
      UUID orgId, UUID branchId, String channel, String name, int priority, boolean active) {
    Org org = orgService.require(orgId);
    Branch branch = branchId != null ? branchService.require(orgId, branchId) : null;
    PriceList list = new PriceList();
    list.setOrg(org);
    list.setBranch(branch);
    list.setChannel(channel);
    list.setName(name);
    list.setPriority(priority);
    list.setActive(active);
    Instant now = Instant.now(clock);
    list.setCreatedAt(now);
    list.setUpdatedAt(now);
    PriceList saved = priceListRepository.save(list);
    auditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .branchId(branchId)
            .action(AuditAction.CREATE)
            .module(AuditModule.PRICING)
            .entityType("PRICE_LIST")
            .entityId(saved.getId())
            .resourceDisplayName(saved.getName())
            .description("Created price list " + saved.getName())
            .afterState(
                Map.of(
                    "name",
                    saved.getName(),
                    "channel",
                    saved.getChannel() != null ? saved.getChannel() : "",
                    "priority",
                    saved.getPriority(),
                    "active",
                    Boolean.TRUE.equals(saved.getActive())))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    return saved;
  }

  @Override
  @Transactional(readOnly = true)
  public PriceList require(UUID orgId, UUID priceListId) {
    return priceListRepository
        .findByIdAndOrgId(priceListId, orgId)
        .orElseThrow(() -> new NotFoundException("PRICE_LIST_NOT_FOUND", "Price list not found"));
  }

  @Override
  @Transactional(readOnly = true)
  public Page<PriceList> list(UUID orgId, Pageable pageable) {
    orgService.require(orgId);
    return priceListRepository.findAllByOrgIdAndActiveTrue(orgId, pageable);
  }

  @Override
  @Transactional
  public PriceList update(
      UUID orgId,
      UUID priceListId,
      UUID branchId,
      String channel,
      String name,
      int priority,
      boolean active) {
    PriceList list = require(orgId, priceListId);
    Map<String, Object> before =
        Map.of(
            "name",
            list.getName(),
            "channel",
            list.getChannel() != null ? list.getChannel() : "",
            "priority",
            list.getPriority(),
            "active",
            Boolean.TRUE.equals(list.getActive()));
    list.setBranch(branchId != null ? branchService.require(orgId, branchId) : null);
    list.setChannel(channel);
    list.setName(name);
    list.setPriority(priority);
    list.setActive(active);
    list.setUpdatedAt(Instant.now(clock));
    PriceList saved = priceListRepository.save(list);
    auditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .branchId(branchId)
            .action(AuditAction.UPDATE)
            .module(AuditModule.PRICING)
            .entityType("PRICE_LIST")
            .entityId(saved.getId())
            .resourceDisplayName(saved.getName())
            .description("Updated price list " + saved.getName())
            .beforeState(before)
            .afterState(
                Map.of(
                    "name",
                    saved.getName(),
                    "channel",
                    saved.getChannel() != null ? saved.getChannel() : "",
                    "priority",
                    saved.getPriority(),
                    "active",
                    Boolean.TRUE.equals(saved.getActive())))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    return saved;
  }

  @Override
  @Transactional
  public void delete(UUID orgId, UUID priceListId) {
    PriceList list = require(orgId, priceListId);
    boolean prevActive = Boolean.TRUE.equals(list.getActive());
    list.setActive(false);
    list.setUpdatedAt(Instant.now(clock));
    priceListRepository.save(list);
    auditService.record(
        AuditEventCommand.builder()
            .orgId(orgId)
            .action(AuditAction.DELETE)
            .module(AuditModule.PRICING)
            .entityType("PRICE_LIST")
            .entityId(list.getId())
            .resourceDisplayName(list.getName())
            .description("Deactivated price list " + list.getName())
            .beforeState(Map.of("active", prevActive))
            .afterState(Map.of("active", false))
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }
}
