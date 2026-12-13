package com.blinc.xpos.common.audit;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AuditRedactionServiceTest {

  private final ObjectMapper objectMapper = new ObjectMapper();
  private final AuditRedactionService redactionService = new AuditRedactionService(objectMapper);

  @Test
  void shouldRedactCredentialsAndSecretsForStorage() {
    JsonNode input =
        objectMapper.valueToTree(
            Map.of(
                "username",
                "alice\r\ninjected",
                "password",
                "super-secret-123",
                "consumerSecret",
                "daraja-secret",
                "passkey",
                "mpesa-passkey",
                "phone",
                "+254712345678"));

    JsonNode stored = redactionService.redactForStorage(input);
    assertThat(stored.get("username").asText()).isEqualTo("alice  injected");
    assertThat(stored.get("password").asText()).isEqualTo(AuditRedactionService.REDACTED);
    assertThat(stored.get("consumerSecret").asText()).isEqualTo(AuditRedactionService.REDACTED);
    assertThat(stored.get("passkey").asText()).isEqualTo(AuditRedactionService.REDACTED);
    // Privileged fields remain in storage, masked only on unprivileged view
    assertThat(stored.get("phone").asText()).isEqualTo("+254712345678");

    JsonNode unprivileged = redactionService.maskForUnprivilegedView(stored);
    assertThat(unprivileged.get("phone").asText()).isEqualTo(AuditRedactionService.REDACTED);

    List<AuditFieldChange> changes =
        List.of(new AuditFieldChange("phone", "Phone", "+254700000001", "+254712345678", false));
    List<AuditFieldChange> maskedChanges = redactionService.maskChangesForUnprivilegedView(changes);
    assertThat(maskedChanges).hasSize(1);
    assertThat(maskedChanges.get(0).masked()).isTrue();
    assertThat(maskedChanges.get(0).previousValue()).isEqualTo(AuditRedactionService.REDACTED);
    assertThat(maskedChanges.get(0).newValue()).isEqualTo(AuditRedactionService.REDACTED);
  }
}
