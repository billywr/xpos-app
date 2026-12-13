package com.blinc.xpos.modules.auditvault.repository;

import com.blinc.xpos.modules.auditvault.domain.AuditLog;
import com.blinc.xpos.modules.auditvault.service.AuditQueryFilter;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

public final class AuditLogSpecifications {

  private AuditLogSpecifications() {}

  public static Specification<AuditLog> withFilter(AuditQueryFilter filter) {
    return (root, query, cb) -> {
      List<Predicate> predicates = new ArrayList<>();
      if (filter.orgId() != null) {
        predicates.add(cb.equal(root.get("org").get("id"), filter.orgId()));
      }
      if (filter.branchId() != null) {
        predicates.add(cb.equal(root.get("branch").get("id"), filter.branchId()));
      }
      if (filter.actorStaffUserId() != null) {
        predicates.add(cb.equal(root.get("actorStaffUser").get("id"), filter.actorStaffUserId()));
      }
      if (filter.actorType() != null) {
        predicates.add(cb.equal(root.get("actorType"), filter.actorType()));
      }
      if (filter.action() != null && !filter.action().isBlank()) {
        predicates.add(
            cb.equal(
                cb.upper(root.get("action")), filter.action().trim().toUpperCase(Locale.ROOT)));
      }
      if (filter.module() != null && !filter.module().isBlank()) {
        predicates.add(
            cb.equal(
                cb.upper(root.get("module")), filter.module().trim().toUpperCase(Locale.ROOT)));
      }
      if (filter.entityType() != null && !filter.entityType().isBlank()) {
        predicates.add(
            cb.equal(
                cb.upper(root.get("entityType")),
                filter.entityType().trim().toUpperCase(Locale.ROOT)));
      }
      if (filter.entityId() != null) {
        predicates.add(cb.equal(root.get("entityId"), filter.entityId()));
      }
      if (filter.outcome() != null) {
        predicates.add(cb.equal(root.get("outcome"), filter.outcome()));
      }
      if (filter.from() != null) {
        predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), filter.from()));
      }
      if (filter.to() != null) {
        predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), filter.to()));
      }
      if (filter.ipAddress() != null && !filter.ipAddress().isBlank()) {
        predicates.add(cb.like(root.get("ipAddress"), "%" + filter.ipAddress().trim() + "%"));
      }
      if (filter.search() != null && !filter.search().isBlank()) {
        String pattern = "%" + filter.search().trim().toLowerCase(Locale.ROOT) + "%";
        predicates.add(
            cb.or(
                cb.like(cb.lower(cb.coalesce(root.get("description"), "")), pattern),
                cb.like(cb.lower(cb.coalesce(root.get("resourceDisplayName"), "")), pattern),
                cb.like(cb.lower(cb.coalesce(root.get("actorDisplayName"), "")), pattern),
                cb.like(cb.lower(cb.coalesce(root.get("entityType"), "")), pattern),
                cb.like(cb.lower(cb.coalesce(root.get("action"), "")), pattern),
                cb.like(cb.lower(cb.coalesce(root.get("requestId"), "")), pattern),
                cb.like(cb.lower(cb.coalesce(root.get("ipAddress"), "")), pattern)));
      }
      return cb.and(predicates.toArray(new Predicate[0]));
    };
  }
}
