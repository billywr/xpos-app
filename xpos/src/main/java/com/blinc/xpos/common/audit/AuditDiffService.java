package com.blinc.xpos.common.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Component;

/** Computes structured field-level differences between before and after snapshots. */
@Component
public class AuditDiffService {

  private static final Set<String> IGNORED_FIELDS = Set.of("createdAt", "updatedAt", "version");

  private final ObjectMapper objectMapper;
  private final AuditRedactionService redactionService;

  public AuditDiffService(ObjectMapper objectMapper, AuditRedactionService redactionService) {
    this.objectMapper = Objects.requireNonNull(objectMapper);
    this.redactionService = Objects.requireNonNull(redactionService);
  }

  public JsonNode toRedactedJson(Object value) {
    if (value == null) {
      return null;
    }
    JsonNode node =
        value instanceof JsonNode jn ? jn : objectMapper.convertValue(value, JsonNode.class);
    return redactionService.redactForStorage(node);
  }

  public List<AuditFieldChange> computeDiff(JsonNode beforeJson, JsonNode afterJson) {
    List<AuditFieldChange> changes = new ArrayList<>();
    if (beforeJson == null && afterJson == null) {
      return changes;
    }
    if (beforeJson instanceof ObjectNode beforeObj && afterJson instanceof ObjectNode afterObj) {
      Set<String> keys = new LinkedHashSet<>();
      beforeObj.fieldNames().forEachRemaining(keys::add);
      afterObj.fieldNames().forEachRemaining(keys::add);
      for (String key : keys) {
        if (IGNORED_FIELDS.contains(key)) {
          continue;
        }
        JsonNode prev = beforeObj.get(key);
        JsonNode next = afterObj.get(key);
        if (!Objects.equals(prev, next)) {
          boolean masked = redactionService.isAlwaysRedactedKey(key);
          changes.add(
              new AuditFieldChange(
                  key,
                  toLabel(key),
                  masked && prev != null && !prev.isNull()
                      ? AuditRedactionService.REDACTED
                      : toScalarOrJson(prev),
                  masked && next != null && !next.isNull()
                      ? AuditRedactionService.REDACTED
                      : toScalarOrJson(next),
                  masked));
        }
      }
    }
    return changes;
  }

  public ArrayNode toChangesJsonNode(List<AuditFieldChange> changes) {
    if (changes == null || changes.isEmpty()) {
      return null;
    }
    return objectMapper.valueToTree(changes);
  }

  public List<AuditFieldChange> fromChangesJsonNode(JsonNode node) {
    if (node == null || !node.isArray()) {
      return List.of();
    }
    List<AuditFieldChange> list = new ArrayList<>();
    Iterator<JsonNode> it = node.elements();
    while (it.hasNext()) {
      AuditFieldChange change = objectMapper.convertValue(it.next(), AuditFieldChange.class);
      list.add(change);
    }
    return list;
  }

  private Object toScalarOrJson(JsonNode node) {
    if (node == null || node.isNull()) {
      return null;
    }
    if (node.isTextual()) {
      return node.asText();
    }
    if (node.isNumber()) {
      return node.numberValue();
    }
    if (node.isBoolean()) {
      return node.booleanValue();
    }
    return objectMapper.convertValue(node, Map.class);
  }

  private static String toLabel(String camelCase) {
    if (camelCase == null || camelCase.isBlank()) {
      return "";
    }
    String spaced = camelCase.replaceAll("([a-z])([A-Z])", "$1 $2").replace('_', ' ');
    return Character.toUpperCase(spaced.charAt(0)) + spaced.substring(1).toLowerCase();
  }
}
