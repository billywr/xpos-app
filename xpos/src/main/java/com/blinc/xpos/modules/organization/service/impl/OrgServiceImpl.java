package com.blinc.xpos.modules.organization.service.impl;

import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.common.constants.enums.StatusCommon;
import com.blinc.xpos.common.error.NotFoundException;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.repository.OrgRepository;
import com.blinc.xpos.modules.organization.service.OrgService;
import com.blinc.xpos.modules.sales.service.TenderTypeService;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrgServiceImpl implements OrgService {

  private static final String CASH_TENDER_CODE = "CASH";
  private static final String CASH_TENDER_NAME = "Cash";
  private static final String MPESA_STK_CODE = "MPESA_STK";
  private static final String MPESA_STK_NAME = "M-Pesa STK";

  private final OrgRepository orgRepository;
  private final TenderTypeService tenderTypeService;
  private final EnterpriseAuditService auditService;
  private final Clock clock;

  public OrgServiceImpl(
      OrgRepository orgRepository,
      @Lazy TenderTypeService tenderTypeService,
      EnterpriseAuditService auditService,
      Clock clock) {
    this.orgRepository = Objects.requireNonNull(orgRepository, "orgRepository");
    this.tenderTypeService = Objects.requireNonNull(tenderTypeService, "tenderTypeService");
    this.auditService = Objects.requireNonNull(auditService, "auditService");
    this.clock = Objects.requireNonNull(clock, "clock");
  }

  @Override
  @Transactional
  public Org create(String name) {
    Org org = new Org();
    org.setName(name);
    org.setStatus(StatusCommon.ACTIVE);
    Instant now = Instant.now(clock);
    org.setCreatedAt(now);
    org.setUpdatedAt(now);
    Org saved = orgRepository.save(org);
    tenderTypeService.create(saved.getId(), CASH_TENDER_CODE, CASH_TENDER_NAME);
    tenderTypeService.create(saved.getId(), MPESA_STK_CODE, MPESA_STK_NAME);
    auditService.record(
        AuditEventCommand.builder()
            .orgId(saved.getId())
            .action(AuditAction.CREATE)
            .module(AuditModule.ORGANIZATION)
            .entityType("ORG")
            .entityId(saved.getId())
            .resourceDisplayName(saved.getName())
            .description("Created organization " + saved.getName())
            .afterState(Map.of("name", saved.getName(), "status", saved.getStatus().name()))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    return saved;
  }

  @Override
  @Transactional(readOnly = true)
  public Org require(UUID orgId) {
    return orgRepository
        .findById(orgId)
        .orElseThrow(() -> new NotFoundException("ORG_NOT_FOUND", "Organization not found"));
  }

  @Override
  @Transactional(readOnly = true)
  public Page<Org> list(Pageable pageable) {
    return orgRepository.findAllByStatusIn(
        java.util.List.of(StatusCommon.ACTIVE, StatusCommon.INACTIVE), pageable);
  }

  @Override
  @Transactional
  public Org update(UUID orgId, String name, StatusCommon status) {
    Org org = require(orgId);
    Map<String, Object> before = Map.of("name", org.getName(), "status", org.getStatus().name());
    org.setName(name);
    if (status != null) {
      org.setStatus(status);
    }
    org.setUpdatedAt(Instant.now(clock));
    Org saved = orgRepository.save(org);
    auditService.record(
        AuditEventCommand.builder()
            .orgId(saved.getId())
            .action(AuditAction.UPDATE)
            .module(AuditModule.ORGANIZATION)
            .entityType("ORG")
            .entityId(saved.getId())
            .resourceDisplayName(saved.getName())
            .description("Updated organization " + saved.getName())
            .beforeState(before)
            .afterState(Map.of("name", saved.getName(), "status", saved.getStatus().name()))
            .outcome(AuditOutcome.SUCCESS)
            .build());
    return saved;
  }

  @Override
  @Transactional
  public void softDelete(UUID orgId) {
    Org org = require(orgId);
    StatusCommon previous = org.getStatus();
    org.setStatus(StatusCommon.DELETED);
    org.setUpdatedAt(Instant.now(clock));
    orgRepository.save(org);
    auditService.record(
        AuditEventCommand.builder()
            .orgId(org.getId())
            .action(AuditAction.DELETE)
            .module(AuditModule.ORGANIZATION)
            .entityType("ORG")
            .entityId(org.getId())
            .resourceDisplayName(org.getName())
            .description("Deleted organization " + org.getName())
            .beforeState(Map.of("status", previous.name()))
            .afterState(Map.of("status", StatusCommon.DELETED.name()))
            .outcome(AuditOutcome.SUCCESS)
            .build());
  }
}
