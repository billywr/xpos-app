package com.blinc.xpos.common.audit;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AuditDiffServiceTest {

  private final ObjectMapper objectMapper = new ObjectMapper();
  private final AuditRedactionService redactionService = new AuditRedactionService(objectMapper);
  private final AuditDiffService diffService = new AuditDiffService(objectMapper, redactionService);

  @Test
  void shouldComputeFieldLevelDiffAndIgnoreTimestamps() {
    JsonNode before =
        diffService.toRedactedJson(
            Map.of(
                "name",
                "Finance",
                "active",
                true,
                "apiKey",
                "old-key",
                "updatedAt",
                "2026-01-01T00:00:00Z"));
    JsonNode after =
        diffService.toRedactedJson(
            Map.of(
                "name",
                "Human Resources",
                "active",
                true,
                "apiKey",
                "new-key",
                "updatedAt",
                "2026-01-02T00:00:00Z"));

    List<AuditFieldChange> changes = diffService.computeDiff(before, after);
    assertThat(changes).hasSize(1);
    assertThat(changes.get(0).field()).isEqualTo("name");
    assertThat(changes.get(0).previousValue()).isEqualTo("Finance");
    assertThat(changes.get(0).newValue()).isEqualTo("Human Resources");
  }
}
