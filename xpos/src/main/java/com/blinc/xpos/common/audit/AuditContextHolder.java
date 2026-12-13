package com.blinc.xpos.common.audit;

/** ThreadLocal holder for request-scoped {@link AuditContext}. */
public final class AuditContextHolder {

  private static final ThreadLocal<AuditContext> HOLDER = new ThreadLocal<>();

  private AuditContextHolder() {}

  public static void set(AuditContext context) {
    if (context == null) {
      HOLDER.remove();
    } else {
      HOLDER.set(context);
    }
  }

  public static AuditContext get() {
    return HOLDER.get();
  }

  public static void clear() {
    HOLDER.remove();
  }
}
