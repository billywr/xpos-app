package com.blinc.xpos.common.audit;

/** Granular permissions governing audit trail access and administration. */
public enum AuditPermission {
  VIEW_AUDIT_TRAIL,
  VIEW_AUDIT_EVENT_DETAILS,
  EXPORT_AUDIT_TRAIL,
  VIEW_SENSITIVE_AUDIT_FIELDS,
  MANAGE_AUDIT_SETTINGS
}
