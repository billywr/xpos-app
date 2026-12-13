package com.blinc.xpos.common.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.springframework.stereotype.Component;

/** Redacts sensitive fields and prevents audit log injection. */
@Component
public class AuditRedactionService {

  public static final String REDACTED = "[REDACTED]";

  private static final Set<String> ALWAYS_REDACTED_KEYS =
      Set.of(
          "password",
          "passkey",
          "secret",
          "clientsecret",
          "consumersecret",
          "consumerkey",
          "initiatorpassword",
          "securitycredential",
          "apikey",
          "accesstoken",
          "refreshtoken",
          "idtoken",
          "token",
          "authorization",
          "privatekey",
          "pin",
          "cvv",
          "cvc",
          "cardnumber",
          "pan");

  private static final Set<String> PRIVILEGED_SENSITIVE_KEYS =
      Set.of(
          "phone",
          "phonenumber",
          "email",
          "nationalid",
          "taxpin",
          "krapin",
          "accountnumber",
          "shortcode",
          "tillnumber",
          "paybill");

  private final ObjectMapper objectMapper;

  public AuditRedactionService(ObjectMapper objectMapper) {
    this.objectMapper = Objects.requireNonNull(objectMapper);
  }

  public JsonNode redactForStorage(JsonNode node) {
    if (node == null || node.isNull()) {
      return null;
    }
    return redactNode(node.deepCopy(), false);
  }

  public JsonNode maskForUnprivilegedView(JsonNode node) {
    if (node == null || node.isNull()) {
      return null;
    }
    return redactNode(node.deepCopy(), true);
  }

  public List<AuditFieldChange> maskChangesForUnprivilegedView(List<AuditFieldChange> changes) {
    if (changes == null || changes.isEmpty()) {
      return changes;
    }
    return changes.stream()
        .map(
            c -> {
              if (isPrivilegedSensitiveKey(c.field()) || isAlwaysRedactedKey(c.field())) {
                return new AuditFieldChange(
                    c.field(),
                    c.label(),
                    c.previousValue() != null ? REDACTED : null,
                    c.newValue() != null ? REDACTED : null,
                    true);
              }
              return c;
            })
        .toList();
  }

  public boolean isAlwaysRedactedKey(String key) {
    if (key == null) {
      return false;
    }
    String normalized = normalizeKey(key);
    if (ALWAYS_REDACTED_KEYS.contains(normalized)) {
      return true;
    }
    return normalized.contains("password")
        || normalized.contains("secret")
        || normalized.contains("passkey")
        || normalized.endsWith("token")
        || normalized.contains("privatekey");
  }

  public boolean isPrivilegedSensitiveKey(String key) {
    if (key == null) {
      return false;
    }
    return PRIVILEGED_SENSITIVE_KEYS.contains(normalizeKey(key));
  }

  public String sanitizeText(String input) {
    if (input == null) {
      return null;
    }
    return input.replaceAll("[\\r\\n\\p{Cntrl}]", " ").trim();
  }

  private JsonNode redactNode(JsonNode node, boolean maskPrivileged) {
    if (node instanceof ObjectNode obj) {
      Iterator<Map.Entry<String, JsonNode>> fields = obj.fields();
      while (fields.hasNext()) {
        Map.Entry<String, JsonNode> entry = fields.next();
        String key = entry.getKey();
        if (isAlwaysRedactedKey(key) || (maskPrivileged && isPrivilegedSensitiveKey(key))) {
          if (entry.getValue() != null && !entry.getValue().isNull()) {
            entry.setValue(TextNode.valueOf(REDACTED));
          }
        } else {
          entry.setValue(redactNode(entry.getValue(), maskPrivileged));
        }
      }
      return obj;
    }
    if (node instanceof ArrayNode arr) {
      for (int i = 0; i < arr.size(); i++) {
        arr.set(i, redactNode(arr.get(i), maskPrivileged));
      }
      return arr;
    }
    if (node instanceof TextNode text) {
      return TextNode.valueOf(sanitizeText(text.asText()));
    }
    return node;
  }

  private static String normalizeKey(String key) {
    return key.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
  }
}
