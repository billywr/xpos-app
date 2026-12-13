package com.blinc.xpos.common.audit;

/** Structured representation of a single field-level change. */
public record AuditFieldChange(
    String field, String label, Object previousValue, Object newValue, boolean masked) {}
