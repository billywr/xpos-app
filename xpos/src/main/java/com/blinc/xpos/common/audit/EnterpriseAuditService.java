package com.blinc.xpos.common.audit;

/** Centralized enterprise audit service usable by all application modules. */
public interface EnterpriseAuditService {

  /**
   * Records an audit event within the active transaction ({@code Propagation.REQUIRED}). Ensures
   * transactional consistency between business mutations and their audit records.
   */
  void record(AuditEventCommand command);

  /**
   * Records an audit event in an independent transaction ({@code Propagation.REQUIRES_NEW}). Use
   * for {@link AuditOutcome#FAILURE} and {@link AuditOutcome#DENIED} events so they persist even
   * when the business transaction rolls back.
   */
  void recordDetached(AuditEventCommand command);
}
