package com.blinc.xpos.modules.mpesa.job;

import com.blinc.xpos.common.audit.AuditAction;
import com.blinc.xpos.common.audit.AuditActorType;
import com.blinc.xpos.common.audit.AuditEventCommand;
import com.blinc.xpos.common.audit.AuditModule;
import com.blinc.xpos.common.audit.AuditOutcome;
import com.blinc.xpos.common.audit.EnterpriseAuditService;
import com.blinc.xpos.config.MpesaProperties;
import com.blinc.xpos.modules.mpesa.domain.MpesaStkRequest;
import com.blinc.xpos.modules.mpesa.domain.MpesaStkStatus;
import com.blinc.xpos.modules.mpesa.repository.MpesaStkRequestRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class MpesaStkTimeoutJob {

  private static final Logger log = LoggerFactory.getLogger(MpesaStkTimeoutJob.class);

  private final MpesaStkRequestRepository mpesaStkRequestRepository;
  private final MpesaProperties mpesaProperties;
  private final EnterpriseAuditService auditService;
  private final Clock clock;

  public MpesaStkTimeoutJob(
      MpesaStkRequestRepository mpesaStkRequestRepository,
      MpesaProperties mpesaProperties,
      EnterpriseAuditService auditService,
      Clock clock) {
    this.mpesaStkRequestRepository = Objects.requireNonNull(mpesaStkRequestRepository);
    this.mpesaProperties = Objects.requireNonNull(mpesaProperties);
    this.auditService = Objects.requireNonNull(auditService);
    this.clock = Objects.requireNonNull(clock);
  }

  @Scheduled(fixedDelayString = "${xpos.mpesa.timeout-job-interval-ms:30000}")
  @Transactional
  public void markStalePendingAsTimeout() {
    Instant cutoff = Instant.now(clock).minusSeconds(mpesaProperties.getStkTimeoutSeconds());
    List<MpesaStkRequest> stale =
        mpesaStkRequestRepository.findPendingOlderThan(MpesaStkStatus.PENDING, cutoff);
    if (stale.isEmpty()) {
      return;
    }
    Instant now = Instant.now(clock);
    for (MpesaStkRequest request : stale) {
      request.setStatus(MpesaStkStatus.TIMEOUT);
      request.setResultDesc("STK push timed out waiting for customer PIN");
      request.setUpdatedAt(now);
    }
    mpesaStkRequestRepository.saveAll(stale);
    for (MpesaStkRequest request : stale) {
      auditService.record(
          AuditEventCommand.builder()
              .orgId(request.getOrg() != null ? request.getOrg().getId() : null)
              .branchId(request.getBranch() != null ? request.getBranch().getId() : null)
              .actorType(AuditActorType.SYSTEM)
              .actorDisplayName("mpesa-stk-timeout-job")
              .action(AuditAction.SYSTEM_JOB)
              .module(AuditModule.MPESA)
              .entityType("MPESA_STK_REQUEST")
              .entityId(request.getId())
              .resourceDisplayName(request.getCheckoutRequestId())
              .description("Timed out stale M-Pesa STK push request")
              .metadata(Map.of("status", MpesaStkStatus.TIMEOUT.name()))
              .outcome(AuditOutcome.SUCCESS)
              .build());
    }
    log.info("Marked {} M-Pesa STK request(s) as TIMEOUT", stale.size());
  }
}
