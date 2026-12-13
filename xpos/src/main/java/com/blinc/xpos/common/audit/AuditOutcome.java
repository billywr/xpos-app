package com.blinc.xpos.common.audit;

/** Execution outcome of an audited operation. */
public enum AuditOutcome {
  SUCCESS,
  FAILURE,
  DENIED,
  PARTIAL_SUCCESS
}
