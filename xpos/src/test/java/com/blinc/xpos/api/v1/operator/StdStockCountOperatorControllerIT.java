package com.blinc.xpos.api.v1.operator;

import static com.blinc.xpos.TestJwtFactory.adminJwt;
import static com.blinc.xpos.TestJwtFactory.operatorJwt;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.blinc.xpos.AbstractIntegrationTest;
import com.blinc.xpos.api.v1.admin.organization.dto.OrgCreateRequest;
import com.blinc.xpos.api.v1.admin.organization.dto.OrgResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/** Integration test for Standard Stock Count Sheet operator API. */
@SpringBootTest
@AutoConfigureMockMvc
class StdStockCountOperatorControllerIT extends AbstractIntegrationTest {

  @Autowired private MockMvc mockMvc;

  @Autowired private ObjectMapper objectMapper;

  @Autowired private JdbcTemplate jdbcTemplate;

  @Test
  void getSheetReturnsRowsFromPriceListItems() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String url =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + date;

    mockMvc
        .perform(get(url).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.date").value(date))
        .andExpect(jsonPath("$.outletId").value(branchId.toString()))
        .andExpect(jsonPath("$.rows.length()").value(1))
        .andExpect(jsonPath("$.rows[0].itemId").value(itemId.toString()))
        .andExpect(jsonPath("$.rows[0].openingStock").value(0))
        .andExpect(jsonPath("$.rows[0].addedStock").value(5))
        .andExpect(jsonPath("$.rows[0].addedTodayStock").value(0));
  }

  @Test
  void getSheetSplitsGrnAddedAndStockTakeAddedToday() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String sessionBody = "{\"branchId\":\"" + branchId + "\"}";
    MvcResult sessionResult =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/stock-count-sessions")
                    .with(operatorJwt())
                    .contentType(APPLICATION_JSON)
                    .content(sessionBody))
            .andExpect(status().isCreated())
            .andReturn();
    UUID sessionId =
        UUID.fromString(
            objectMapper
                .readTree(sessionResult.getResponse().getContentAsString())
                .get("id")
                .asText());

    String lineBody = """
        {"itemId":"%s","countedQty":8}
        """.formatted(itemId);
    mockMvc
        .perform(
            post("/api/v1/admin/orgs/" + orgId + "/stock-count-sessions/" + sessionId + "/lines")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(lineBody))
        .andExpect(status().isOk());

    mockMvc
        .perform(
            post("/api/v1/admin/orgs/" + orgId + "/stock-count-sessions/" + sessionId + "/close")
                .with(operatorJwt()))
        .andExpect(status().isOk());

    String date = LocalDate.now().toString();
    String url =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + date;

    mockMvc
        .perform(get(url).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(0))
        .andExpect(jsonPath("$.rows[0].addedStock").value(5))
        .andExpect(jsonPath("$.rows[0].addedTodayStock").value(3));
  }

  @Test
  void getSheetAddedStockIsNetGrnInMinusOutAfterReceiptLineReduction() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    String grnBody =
        """
        {"branchId":"%s","supplierId":"%s","lines":[{"itemId":"%s","qty":5,"receivedUnitCost":80.00}]}
        """
            .formatted(branchId, supplierId, itemId);
    MvcResult grnResult =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes")
                    .with(operatorJwt())
                    .contentType(APPLICATION_JSON)
                    .content(grnBody))
            .andExpect(status().isCreated())
            .andReturn();
    String grnJson = grnResult.getResponse().getContentAsString();
    UUID grnId = UUID.fromString(objectMapper.readTree(grnJson).get("id").asText());
    String receivedAtForPatch = objectMapper.readTree(grnJson).get("receivedAt").asText();

    String patchBody =
        "{\"supplierId\":\""
            + supplierId
            + "\",\"receivedAt\":\""
            + receivedAtForPatch
            + "\",\"lines\":[{\"itemId\":\""
            + itemId
            + "\",\"qty\":2,\"receivedUnitCost\":80.00}]}";
    mockMvc
        .perform(
            patch("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes/" + grnId)
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(patchBody))
        .andExpect(status().isOk());

    String date = LocalDate.now().toString();
    String url =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + date;

    mockMvc
        .perform(get(url).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(0))
        .andExpect(jsonPath("$.rows[0].addedStock").value(2));
  }

  @Test
  void saveCountsSecondPutUpdatesClosingWhenSnapshotAlreadyExists() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String firstSave =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(date, branchId, itemId);
    String secondSave =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":7}]}
        """
            .formatted(date, branchId, itemId);
    String url = "/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count";

    mockMvc
        .perform(put(url).with(operatorJwt()).contentType(APPLICATION_JSON).content(firstSave))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].closingStock").value(5));

    mockMvc
        .perform(put(url).with(operatorJwt()).contentType(APPLICATION_JSON).content(secondSave))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].closingStock").value(7));

    Integer rowCount =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM std_stock_count_snapshot
            WHERE branch_id = ? AND item_id = ? AND business_date = ?
            """,
            Integer.class,
            branchId,
            itemId,
            LocalDate.parse(date));
    assertEquals(1, rowCount);
  }

  @Test
  void saveCountsPersistsAndReturnsUpdatedSheet() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":12}]}
        """
            .formatted(date, branchId, itemId);

    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].closingStock").value(12))
        .andExpect(jsonPath("$.rows[0].lastSavedAt").exists());

    mockMvc
        .perform(
            get("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count?date="
                    + date)
                .with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].closingStock").value(12));
  }

  @Test
  void getSheetUsesPreviousBusinessDayClosingAsOpening() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate yesterday = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String saveYesterday =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(yesterday, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveYesterday))
        .andExpect(status().isOk());

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(5));
  }

  @Test
  void getSheetUsesLatestPriorSnapshotWhenDaysSkipped() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate threeDaysAgo = today.minusDays(3);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    String saveThreeDaysAgo =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(threeDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveThreeDaysAgo))
        .andExpect(status().isOk());

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(10));
  }

  @Test
  void getSheetAddedReflectsSameDayGrnOnlyWhenDaysSkipped() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate threeDaysAgo = today.minusDays(3);
    LocalDate twoDaysAgo = today.minusDays(2);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    String saveThreeDaysAgo =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(threeDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveThreeDaysAgo))
        .andExpect(status().isOk());

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 5, twoDaysAgo, zone);
    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 3, today, zone);

    String urlTwoDaysAgo =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + twoDaysAgo;
    mockMvc
        .perform(get(urlTwoDaysAgo).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(10))
        .andExpect(jsonPath("$.rows[0].addedStock").value(5));

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(10))
        .andExpect(jsonPath("$.rows[0].addedStock").value(3));
  }

  @Test
  void getSheetSkipsBlankBulkZeroSaveWhenCarryingOpeningForward() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate threeDaysAgo = today.minusDays(3);
    LocalDate yesterday = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId, "Balozi bottle");
    UUID itemId2 = createItem(orgId, "Best gin 250ml");

    String saveThreeDaysAgo =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(threeDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveThreeDaysAgo))
        .andExpect(status().isOk());

    String blankBulkSave =
        """
        {"date":"%s","outletId":"%s","counts":[\
        {"itemId":"%s","closingStock":0},\
        {"itemId":"%s","closingStock":0}]}
        """
            .formatted(yesterday, branchId, itemId, itemId2);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(blankBulkSave))
        .andExpect(status().isOk());

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(10));
  }

  @Test
  void saveCountsPersistsCommentsWhenProvided() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":4,"comments":"Shelf check"}]}
        """
            .formatted(date, branchId, itemId);

    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].comments").value("Shelf check"));

    mockMvc
        .perform(
            get("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count?date="
                    + date)
                .with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].comments").value("Shelf check"));
  }

  @Test
  void getSheetOpeningReflectsGrnReceivedAfterLastSave() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);
    Instant priorMorning = priorDay.atTime(8, 0).atZone(zone).toInstant();

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":0}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 1, priorDay, zone);
    backdateSnapshotLastSavedAt(branchId, itemId, priorDay, priorMorning);

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(1))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0));
  }

  @Test
  void getSheetOpeningDoesNotDoubleCountGrnWhenSavedClosingEqualsDayTotal() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);
    Instant priorMorning = priorDay.atTime(8, 0).atZone(zone).toInstant();

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId, "Bond 7 - 750ml");

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 1, priorDay, zone);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":1}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    backdateSnapshotLastSavedAt(branchId, itemId, priorDay, priorMorning);

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(1))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0));
  }

  @Test
  void getSheetOpeningUnchangedWhenClosingSavedAfterGrn() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 7, priorDay, zone);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":7}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(7))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0));
  }

  @Test
  void getSheetOpeningAddsLateStockTakeAfterSave() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);
    Instant priorMorning = priorDay.atTime(8, 0).atZone(zone).toInstant();
    Instant priorEvening = priorDay.atTime(18, 0).atZone(zone).toInstant();

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    backdateSnapshotLastSavedAt(branchId, itemId, priorDay, priorMorning);

    String sessionBody = "{\"branchId\":\"" + branchId + "\"}";
    MvcResult sessionResult =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/stock-count-sessions")
                    .with(operatorJwt())
                    .contentType(APPLICATION_JSON)
                    .content(sessionBody))
            .andExpect(status().isCreated())
            .andReturn();
    UUID sessionId =
        UUID.fromString(
            objectMapper
                .readTree(sessionResult.getResponse().getContentAsString())
                .get("id")
                .asText());

    String lineBody = """
        {"itemId":"%s","countedQty":8}
        """.formatted(itemId);
    mockMvc
        .perform(
            post("/api/v1/admin/orgs/" + orgId + "/stock-count-sessions/" + sessionId + "/lines")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(lineBody))
        .andExpect(status().isOk());

    mockMvc
        .perform(
            post("/api/v1/admin/orgs/" + orgId + "/stock-count-sessions/" + sessionId + "/close")
                .with(operatorJwt()))
        .andExpect(status().isOk());

    jdbcTemplate.update(
        """
        UPDATE stock_movement SET created_at = ?
        WHERE org_id = ? AND branch_id = ? AND item_id = ?
          AND movement_type = 'ADJUST' AND source_type = 'STOCKTAKE'
        """,
        Timestamp.from(priorEvening),
        orgId,
        branchId,
        itemId);

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(13));
  }

  @Test
  void getSheetOpeningUsesDayTotalWhenSavedClosingEqualsOpeningAndGrnSameDay() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);
    LocalDate twoDaysAgo = today.minusDays(2);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId, "Viceroy 250ml");

    String seedOpening =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":1}]}
        """
            .formatted(twoDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(seedOpening))
        .andExpect(status().isOk());

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 2, priorDay, zone);

    String staleSave =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":1}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(staleSave))
        .andExpect(status().isOk());

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(3))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0));
  }

  @Test
  void getSheetOpeningRespectsSalesWhenSavedClosingBelowOpening() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);
    LocalDate twoDaysAgo = today.minusDays(2);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId, "Viceroy 750ml");

    String seedOpening =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":8}]}
        """
            .formatted(twoDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(seedOpening))
        .andExpect(status().isOk());

    String soldSave =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(soldSave))
        .andExpect(status().isOk());

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(5))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0));
  }

  @Test
  void getSheetOpeningReflectsClosingAfterSameDayGrnAndSales() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);
    LocalDate twoDaysAgo = today.minusDays(2);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId, "K.C 250ml");

    String seedOpening =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":24.25}]}
        """
            .formatted(twoDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(seedOpening))
        .andExpect(status().isOk());

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 2, priorDay, zone);

    String soldAfterGrnSave =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":24.75}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(soldAfterGrnSave))
        .andExpect(status().isOk());

    String urlPrior =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + priorDay;
    mockMvc
        .perform(get(urlPrior).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(24.25))
        .andExpect(jsonPath("$.rows[0].addedStock").value(2))
        .andExpect(jsonPath("$.rows[0].closingStock").value(24.75));

    String urlToday =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(24.75))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0));
  }

  @Test
  void getSheetNotFoundWhenStaffNotInOrg() throws Exception {
    UUID orgId = createOrg();
    UUID otherOrgId = createOrg();
    UUID businessId = createBusiness(otherOrgId);
    UUID otherBranchId = createBranch(otherOrgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, createBranch(orgId, createBusiness(orgId)));

    String date = LocalDate.now().toString();
    String url =
        "/api/v1/operator/orgs/"
            + otherOrgId
            + "/branches/"
            + otherBranchId
            + "/std-stock-count?date="
            + date;

    mockMvc.perform(get(url).with(operatorJwt())).andExpect(status().isNotFound());
  }

  @Test
  void autoSyncCarryForwardPersistsTodayAfterPriorDaySave() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    mockMvc
        .perform(post(stdStockCountBase(orgId, branchId) + "/auto-sync").with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.date").value(today.toString()))
        .andExpect(jsonPath("$.rowsSynced").value(1));

    assertSnapshotClosingQty(branchId, itemId, today, new BigDecimal("10.000"));
  }

  @Test
  void autoSyncCarryForwardBackfillsSkippedDays() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate threeDaysAgo = today.minusDays(3);
    LocalDate twoDaysAgo = today.minusDays(2);
    LocalDate yesterday = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId);

    String saveThreeDaysAgo =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(threeDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveThreeDaysAgo))
        .andExpect(status().isOk());

    mockMvc
        .perform(post(stdStockCountBase(orgId, branchId) + "/auto-sync").with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rowsSynced").value(3));

    assertSnapshotClosingQty(branchId, itemId, twoDaysAgo, new BigDecimal("10.000"));
    assertSnapshotClosingQty(branchId, itemId, yesterday, new BigDecimal("10.000"));
    assertSnapshotClosingQty(branchId, itemId, today, new BigDecimal("10.000"));
  }

  @Test
  void autoSyncCarryForwardIncludesGrnOnGapDay() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate threeDaysAgo = today.minusDays(3);
    LocalDate twoDaysAgo = today.minusDays(2);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    String saveThreeDaysAgo =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(threeDaysAgo, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveThreeDaysAgo))
        .andExpect(status().isOk());

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 5, twoDaysAgo, zone);

    mockMvc
        .perform(post(stdStockCountBase(orgId, branchId) + "/auto-sync").with(operatorJwt()))
        .andExpect(status().isOk());

    assertSnapshotClosingQty(branchId, itemId, twoDaysAgo, new BigDecimal("15.000"));
  }

  @Test
  void autoSyncCarryForwardDoesNotOverwriteIntentionalSalesClosing() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    mockMvc
        .perform(post(stdStockCountBase(orgId, branchId) + "/auto-sync").with(operatorJwt()))
        .andExpect(status().isOk());

    assertSnapshotClosingQty(branchId, itemId, priorDay, new BigDecimal("5.000"));
    assertSnapshotCountForDate(branchId, priorDay, 1);
  }

  @Test
  void autoSyncDoesNotOverwriteClosingAtOpeningAfterSameDayGrn() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId, "Kane xtra 250ml");

    String seedPrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":6.25}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(seedPrior))
        .andExpect(status().isOk());

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 3, today, zone);

    String saveToday =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":6.25}]}
        """
            .formatted(today, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveToday))
        .andExpect(status().isOk());

    backdateSnapshotLastSavedAt(
        branchId, itemId, today, today.atTime(19, 0).atZone(zone).toInstant());

    String urlToday = stdStockCountBase(orgId, branchId) + "?date=" + today;
    mockMvc
        .perform(get(urlToday).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(6.25))
        .andExpect(jsonPath("$.rows[0].addedStock").value(3))
        .andExpect(jsonPath("$.rows[0].closingStock").value(6.25))
        .andExpect(jsonPath("$.rows[0].firstStockAddedAt").exists());

    mockMvc
        .perform(post(stdStockCountBase(orgId, branchId) + "/auto-sync").with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rowsSynced").value(0));

    assertSnapshotClosingQty(branchId, itemId, today, new BigDecimal("6.250"));
  }

  @Test
  void autoSyncCarryForwardIsIdempotent() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":8}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put(stdStockCountBase(orgId, branchId))
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    String autoSyncUrl = stdStockCountBase(orgId, branchId) + "/auto-sync";
    mockMvc
        .perform(post(autoSyncUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rowsSynced").value(1));

    mockMvc
        .perform(post(autoSyncUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rowsSynced").value(0));

    assertSnapshotCountForDate(branchId, today, 1);
    assertSnapshotClosingQty(branchId, itemId, today, new BigDecimal("8.000"));
  }

  private static String stdStockCountBase(UUID orgId, UUID branchId) {
    return "/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count";
  }

  private void assertSnapshotClosingQty(
      UUID branchId, UUID itemId, LocalDate businessDate, BigDecimal expected) {
    BigDecimal closing =
        jdbcTemplate.queryForObject(
            """
            SELECT closing_qty FROM std_stock_count_snapshot
            WHERE branch_id = ? AND item_id = ? AND business_date = ?
            """,
            BigDecimal.class,
            branchId,
            itemId,
            businessDate);
    assertEquals(0, expected.compareTo(closing));
  }

  private void assertSnapshotCountForDate(UUID branchId, LocalDate businessDate, int expected) {
    Integer count =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM std_stock_count_snapshot
            WHERE branch_id = ? AND business_date = ?
            """,
            Integer.class,
            branchId,
            businessDate);
    assertEquals(expected, count);
  }

  private UUID createOrg() throws Exception {
    String body =
        objectMapper.writeValueAsString(
            new OrgCreateRequest("Test Org StdStockCount " + UUID.randomUUID()));
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    OrgResponse org =
        objectMapper.readValue(result.getResponse().getContentAsString(), OrgResponse.class);
    return org.id();
  }

  private UUID createBusiness(UUID orgId) throws Exception {
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/businesses")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content("{\"legalName\":\"Biz\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private UUID createBranch(UUID orgId, UUID businessId) throws Exception {
    return createBranch(orgId, businessId, "Branch");
  }

  private UUID createBranch(UUID orgId, UUID businessId, String name) throws Exception {
    String body =
        """
        {"businessId":"%s","name":"%s","timezone":"Africa/Nairobi","currency":"KES"}
        """
            .formatted(businessId, name);
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/branches")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private UUID createStaffUser(UUID orgId) throws Exception {
    return createStaffUserWithIam(orgId, "operator");
  }

  private UUID createStaffUserWithIam(UUID orgId, String iamUserId) throws Exception {
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/staff-users")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(
                        "{\"iamUserId\":\"" + iamUserId + "\",\"username\":\"" + iamUserId + "\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private void assignStaffToBranch(UUID orgId, UUID staffUserId, UUID branchId) throws Exception {
    mockMvc
        .perform(
            post("/api/v1/admin/orgs/" + orgId + "/staff-users/" + staffUserId + "/branches")
                .with(adminJwt())
                .contentType(APPLICATION_JSON)
                .content("{\"branchId\":\"" + branchId + "\",\"primary\":true}"))
        .andExpect(status().isCreated());
  }

  private UUID createItem(UUID orgId) throws Exception {
    return createItem(orgId, "Test Product");
  }

  private UUID createItem(UUID orgId, String name) throws Exception {
    UUID taxProfileId = createTaxProfile(orgId);
    String body =
        """
        {"name":"%s","itemType":"STOCK","taxProfileId":"%s",\
        "trackInventory":true,"active":true,\
        "buyingPrice":80.00,"defaultSellingPrice":99.50,"visibleInPos":true}
        """
            .formatted(name, taxProfileId);
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/items")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private UUID createTaxProfile(UUID orgId) throws Exception {
    String body =
        """
        {"name":"VAT Standard %s","vatCategory":"STANDARD","serviceChargeRate":0,"levyRate":0}
        """
            .formatted(UUID.randomUUID());
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/tax-profiles")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private UUID createSupplier(UUID orgId) throws Exception {
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/suppliers")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content("{\"name\":\"Supplier " + UUID.randomUUID() + "\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  @Test
  void reconcilePreviewShowsVarianceAndPostUpdatesOnHand() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(date, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk());

    setOnHandQty(orgId, branchId, itemId, new BigDecimal("3.000"));

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + date;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(1))
        .andExpect(jsonPath("$.lines.length()").value(1))
        .andExpect(jsonPath("$.lines[0].closingStock").value(5))
        .andExpect(jsonPath("$.lines[0].onHandQty").value(3))
        .andExpect(jsonPath("$.lines[0].variance").value(2));

    String reconcileBody =
        """
        {"date":"%s","outletId":"%s"}
        """.formatted(date, branchId);
    mockMvc
        .perform(
            post("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count/reconcile-inventory")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(reconcileBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.adjustedCount").value(1));

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/" + orgId + "/inventory-report?branchId=" + branchId)
                .with(adminJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].onHandQty").value(5));

    Integer adjustCount =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM stock_movement
            WHERE org_id = ? AND branch_id = ? AND item_id = ?
              AND movement_type = 'ADJUST' AND source_type = 'STD_STOCK_COUNT_RECONCILE'
            """,
            Integer.class,
            orgId,
            branchId,
            itemId);
    assertEquals(1, adjustCount);
  }

  @Test
  void reconcileOnceClearsPreviewWithoutInflatingAddedToday() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(date, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk());

    setOnHandQty(orgId, branchId, itemId, new BigDecimal("3.000"));

    String sheetUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + date;
    mockMvc
        .perform(get(sheetUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].addedTodayStock").value(0));

    String reconcileBody =
        """
        {"date":"%s","outletId":"%s"}
        """.formatted(date, branchId);
    mockMvc
        .perform(
            post("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count/reconcile-inventory")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(reconcileBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.adjustedCount").value(1));

    mockMvc
        .perform(get(sheetUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].addedTodayStock").value(0))
        .andExpect(jsonPath("$.rows[0].closingStock").value(5));

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + date;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(0))
        .andExpect(jsonPath("$.lines.length()").value(0));

    assertReconcileMovementUsesDedicatedSourceType(orgId, branchId, itemId);
  }

  @Test
  void reconcilePreviewReturnsZeroWhenAlreadyMatched() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":5}]}
        """
            .formatted(date, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk());

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + date;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(0))
        .andExpect(jsonPath("$.itemsAlreadyMatched").value(1))
        .andExpect(jsonPath("$.lines.length()").value(0));

    String reconcileBody =
        """
        {"date":"%s","outletId":"%s"}
        """.formatted(date, branchId);
    mockMvc
        .perform(
            post("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count/reconcile-inventory")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(reconcileBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.adjustedCount").value(0));
  }

  @Test
  void reconcileRejectsNonTodayDate() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    LocalDate yesterday = LocalDate.now().minusDays(1);
    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + yesterday;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("RECONCILE_DATE_NOT_TODAY"));
  }

  @Test
  void reconcilePreviewAdjustsWhenSavedClosingIsZeroAndOnHandPositive() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":0}]}
        """
            .formatted(date, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk());

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + date;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(1))
        .andExpect(jsonPath("$.lines.length()").value(1))
        .andExpect(jsonPath("$.lines[0].closingStock").value(0))
        .andExpect(jsonPath("$.lines[0].onHandQty").value(5))
        .andExpect(jsonPath("$.lines[0].variance").value(-5));

    String reconcileBody =
        """
        {"date":"%s","outletId":"%s"}
        """.formatted(date, branchId);
    mockMvc
        .perform(
            post("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count/reconcile-inventory")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(reconcileBody))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.adjustedCount").value(1));

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/" + orgId + "/inventory-report?branchId=" + branchId)
                .with(adminJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].onHandQty").value(0));
  }

  @Test
  void reconcilePreviewAdjustsWhenEffectiveClosingZeroAndOnHandPositive() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID itemId = createItem(orgId);
    jdbcTemplate.update(
        """
        INSERT INTO inventory_item (org_id, branch_id, item_id, on_hand_qty, reserved_qty, updated_at)
        VALUES (?, ?, ?, ?, 0, now())
        """,
        orgId,
        branchId,
        itemId,
        new BigDecimal("3.000"));

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + LocalDate.now();
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(1))
        .andExpect(jsonPath("$.lines.length()").value(1))
        .andExpect(jsonPath("$.lines[0].closingStock").value(0))
        .andExpect(jsonPath("$.lines[0].onHandQty").value(3))
        .andExpect(jsonPath("$.lines[0].variance").value(-3));
  }

  @Test
  void reconcilePreviewMatchedWhenSavedClosingZeroAndOnHandZero() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);
    setOnHandQty(orgId, branchId, itemId, new BigDecimal("0.000"));

    String date = LocalDate.now().toString();
    String saveBody =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":0}]}
        """
            .formatted(date, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveBody))
        .andExpect(status().isOk());

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + date;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(0))
        .andExpect(jsonPath("$.lines.length()").value(0))
        .andExpect(jsonPath("$.itemsAlreadyMatched").value(1));
  }

  @Test
  void reconcilePreviewExcludesUnsavedClosing() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);
    createGrnForItem(orgId, branchId, supplierId, itemId);

    setOnHandQty(orgId, branchId, itemId, new BigDecimal("3.000"));

    String date = LocalDate.now().toString();
    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + date;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(0))
        .andExpect(jsonPath("$.lines.length()").value(0));
  }

  @Test
  void reconcilePreviewExcludesStaleSavedClosingWhenStockReceivedAfterSave() throws Exception {
    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate priorDay = today.minusDays(1);

    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);

    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 10, priorDay, zone);

    String savePrior =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(priorDay, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(savePrior))
        .andExpect(status().isOk());

    String saveToday =
        """
        {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":10}]}
        """
            .formatted(today, branchId, itemId);
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(saveToday))
        .andExpect(status().isOk());

    Instant oneHourAgo = Instant.now().minusSeconds(3600);
    backdateSnapshotLastSavedAt(branchId, itemId, today, oneHourAgo);

    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 40, today, zone);

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/" + orgId + "/inventory-report?branchId=" + branchId)
                .with(adminJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].onHandQty").value(50));

    String previewUrl =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count/reconcile-preview?date="
            + today;
    mockMvc
        .perform(get(previewUrl).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.itemsAdjusted").value(0))
        .andExpect(jsonPath("$.lines.length()").value(0));
  }

  @Test
  void getSheetOrdersItemsBySalesAmountYieldDescendingThenNameAscending() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);
    UUID terminalId = createTerminal(orgId, branchId);

    UUID itemZebra = createItem(orgId, "Zebra Gin");
    UUID itemAlpha = createItem(orgId, "Alpha Whiskey");
    UUID itemBeta = createItem(orgId, "Beta Beer");
    UUID itemDelta = createItem(orgId, "Delta Wine");

    UUID saleId = UUID.randomUUID();
    LocalDate todayDate = LocalDate.now();
    jdbcTemplate.update(
        """
        INSERT INTO sale (id, org_id, branch_id, terminal_id, status, subtotal, tax_total,\
        discount_total, service_charge_total, total, created_by_staff_user_id, created_at,\
        completed_at, business_date)
        VALUES (?, ?, ?, ?, 'COMPLETED', 1250.00, 0, 0, 0, 1250.00, ?, ?, ?, ?)
        """,
        saleId,
        orgId,
        branchId,
        terminalId,
        staffUserId,
        Timestamp.from(Instant.now()),
        Timestamp.from(Instant.now()),
        todayDate);

    jdbcTemplate.update(
        """
        INSERT INTO sale_line (id, org_id, sale_id, item_id, qty, unit_price, line_subtotal, line_total, created_at)
        VALUES (?, ?, ?, ?, 1.0, 1000.00, 1000.00, 1000.00, ?)
        """,
        UUID.randomUUID(),
        orgId,
        saleId,
        itemZebra,
        Timestamp.from(Instant.now()));

    jdbcTemplate.update(
        """
        INSERT INTO sale_line (id, org_id, sale_id, item_id, qty, unit_price, line_subtotal, line_total, created_at)
        VALUES (?, ?, ?, ?, 5.0, 50.00, 250.00, 250.00, ?)
        """,
        UUID.randomUUID(),
        orgId,
        saleId,
        itemAlpha,
        Timestamp.from(Instant.now()));

    String date = todayDate.toString();
    String url =
        "/api/v1/operator/orgs/"
            + orgId
            + "/branches/"
            + branchId
            + "/std-stock-count?date="
            + date;

    mockMvc
        .perform(get(url).with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows.length()").value(4))
        .andExpect(jsonPath("$.rows[0].name").value("Zebra Gin"))
        .andExpect(jsonPath("$.rows[1].name").value("Alpha Whiskey"))
        .andExpect(jsonPath("$.rows[2].name").value("Beta Beer"))
        .andExpect(jsonPath("$.rows[3].name").value("Delta Wine"));
  }

  private UUID createTerminal(UUID orgId, UUID branchId) throws Exception {
    String body = "{\"terminalCode\":\"T1\"}";
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/branches/" + branchId + "/terminals")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private void setOnHandQty(UUID orgId, UUID branchId, UUID itemId, BigDecimal qty) {
    jdbcTemplate.update(
        "UPDATE inventory_item SET on_hand_qty = ? WHERE org_id = ? AND branch_id = ? AND item_id = ?",
        qty,
        orgId,
        branchId,
        itemId);
  }

  private void assertReconcileMovementUsesDedicatedSourceType(
      UUID orgId, UUID branchId, UUID itemId) {
    Integer reconcileMovementCount =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM stock_movement
            WHERE org_id = ? AND branch_id = ? AND item_id = ?
              AND movement_type = 'ADJUST' AND source_type = 'STD_STOCK_COUNT_RECONCILE'
            """,
            Integer.class,
            orgId,
            branchId,
            itemId);
    assertEquals(1, reconcileMovementCount);

    Integer stocktakeAddedTodayCount =
        jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM stock_movement
            WHERE org_id = ? AND branch_id = ? AND item_id = ?
              AND movement_type = 'ADJUST' AND source_type = 'STOCKTAKE' AND qty > 0
            """,
            Integer.class,
            orgId,
            branchId,
            itemId);
    assertEquals(0, stocktakeAddedTodayCount);
  }

  private void backdateSnapshotLastSavedAt(
      UUID branchId, UUID itemId, LocalDate businessDate, Instant lastSavedAt) {
    jdbcTemplate.update(
        """
        UPDATE std_stock_count_snapshot SET last_saved_at = ?
        WHERE branch_id = ? AND item_id = ? AND business_date = ?
        """,
        Timestamp.from(lastSavedAt),
        branchId,
        itemId,
        businessDate);
  }

  @Test
  void deleteGrnAfterSaveAutomaticallyAdjustsClosingAndSnapshot() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);
    UUID adminStaffUserId = createStaffUserWithIam(orgId, "admin");
    assignStaffToBranch(orgId, adminStaffUserId, branchId);
    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    LocalDate today = LocalDate.now();
    LocalDate yesterday = today.minusDays(1);
    ZoneId zone = ZoneId.of("Africa/Nairobi");

    // 1. Initial 3 units received yesterday and saved with closing 3
    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 3, yesterday, zone);
    saveStdCount(orgId, branchId, yesterday, itemId, 3);

    // 2. Receive 12 units today and save closing 15
    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 12, today, zone);
    saveStdCount(orgId, branchId, today, itemId, 15);

    String query =
        "SELECT closing_qty FROM std_stock_count_snapshot WHERE branch_id = ? AND item_id = ? AND business_date = ?";
    BigDecimal closingBefore =
        jdbcTemplate.queryForObject(query, BigDecimal.class, branchId, itemId, today);
    assertEquals(0, new BigDecimal("15").compareTo(closingBefore));

    // 3. Delete today's GRN receipt permanently
    UUID grnId =
        jdbcTemplate.queryForObject(
            "SELECT grn_id FROM grn_line WHERE item_id = ? ORDER BY created_at DESC LIMIT 1",
            UUID.class,
            itemId);
    mockMvc
        .perform(
            delete("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes/" + grnId)
                .with(adminJwt()))
        .andExpect(status().isNoContent());

    // 4. Verify getSheet today: Closing automatically clamped to 3 (NOT 15)
    mockMvc
        .perform(
            get("/api/v1/operator/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/std-stock-count?date="
                    + today)
                .with(operatorJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rows[0].openingStock").value(3))
        .andExpect(jsonPath("$.rows[0].addedStock").value(0))
        .andExpect(jsonPath("$.rows[0].closingStock").value(3));

    // 5. Verify DB snapshot for today was clamped from 15 to 3
    BigDecimal closingAfter =
        jdbcTemplate.queryForObject(query, BigDecimal.class, branchId, itemId, today);
    assertEquals(0, new BigDecimal("3").compareTo(closingAfter));
  }

  @Test
  void savingYesterdayCountTodayAdjustsExistingTodayClosingUpAndDown() throws Exception {
    UUID orgId = createOrg();
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);
    UUID adminStaffUserId = createStaffUserWithIam(orgId, "admin");
    assignStaffToBranch(orgId, adminStaffUserId, branchId);
    UUID supplierId = createSupplier(orgId);
    UUID itemLowerId = createItem(orgId);
    UUID itemHigherId = createItem(orgId);

    LocalDate today = LocalDate.now();
    LocalDate yesterday = today.minusDays(1);
    LocalDate twoDaysAgo = today.minusDays(2);
    ZoneId zone = ZoneId.of("Africa/Nairobi");

    // 1. Two days ago: itemLower = 20, itemHigher = 10
    createGrnForItemOnDate(orgId, branchId, supplierId, itemLowerId, 20, twoDaysAgo, zone);
    createGrnForItemOnDate(orgId, branchId, supplierId, itemHigherId, 10, twoDaysAgo, zone);
    saveStdCount(orgId, branchId, twoDaysAgo, itemLowerId, 20);
    saveStdCount(orgId, branchId, twoDaysAgo, itemHigherId, 10);

    // 2. Today's snapshot was saved/auto-synced before yesterday was counted: 20 and 10
    saveStdCount(orgId, branchId, today, itemLowerId, 20);
    saveStdCount(orgId, branchId, today, itemHigherId, 10);

    // 3. Yesterday had a GRN of +8 on itemHigher (total 18), and operator switches to yesterday
    //    today and records yesterday's closing: itemLower = 15 (< 20), itemHigher = 18 (> 10).
    createGrnForItemOnDate(orgId, branchId, supplierId, itemHigherId, 8, yesterday, zone);
    saveStdCount(orgId, branchId, yesterday, itemLowerId, 15);
    saveStdCount(orgId, branchId, yesterday, itemHigherId, 18);

    // 4. Navigating to today's sheet immediately reflects yesterday's closing in both Open and
    // Close
    MvcResult todayRes =
        mockMvc
            .perform(
                get("/api/v1/operator/orgs/"
                        + orgId
                        + "/branches/"
                        + branchId
                        + "/std-stock-count?date="
                        + today)
                    .with(operatorJwt()))
            .andExpect(status().isOk())
            .andReturn();
    JsonNode rows = objectMapper.readTree(todayRes.getResponse().getContentAsString()).get("rows");
    JsonNode lowerRow = null;
    JsonNode higherRow = null;
    for (JsonNode r : rows) {
      if (itemLowerId.toString().equals(r.get("itemId").asText())) {
        lowerRow = r;
      } else if (itemHigherId.toString().equals(r.get("itemId").asText())) {
        higherRow = r;
      }
    }
    assertEquals(0, new BigDecimal("15").compareTo(lowerRow.get("openingStock").decimalValue()));
    assertEquals(0, new BigDecimal("15").compareTo(lowerRow.get("closingStock").decimalValue()));
    assertEquals(0, new BigDecimal("18").compareTo(higherRow.get("openingStock").decimalValue()));
    assertEquals(0, new BigDecimal("18").compareTo(higherRow.get("closingStock").decimalValue()));

    // 5. DB snapshots for today were also updated immediately
    String query =
        "SELECT closing_qty FROM std_stock_count_snapshot WHERE branch_id = ? AND item_id = ? AND business_date = ?";
    BigDecimal dbLower =
        jdbcTemplate.queryForObject(query, BigDecimal.class, branchId, itemLowerId, today);
    BigDecimal dbHigher =
        jdbcTemplate.queryForObject(query, BigDecimal.class, branchId, itemHigherId, today);
    assertEquals(0, new BigDecimal("15").compareTo(dbLower));
    assertEquals(0, new BigDecimal("18").compareTo(dbHigher));
  }

  private void saveStdCount(UUID orgId, UUID branchId, LocalDate date, UUID itemId, int closing)
      throws Exception {
    String payload =
        "{\"date\":\""
            + date
            + "\",\"outletId\":\""
            + branchId
            + "\",\"counts\":[{\"itemId\":\""
            + itemId
            + "\",\"closingStock\":"
            + closing
            + "}]}";
    mockMvc
        .perform(
            put("/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(payload))
        .andExpect(status().isOk());
  }

  private void createGrnForItem(UUID orgId, UUID branchId, UUID supplierId, UUID itemId)
      throws Exception {
    createGrnForItemOnDate(
        orgId, branchId, supplierId, itemId, 5, LocalDate.now(), ZoneId.of("Africa/Nairobi"));
  }

  private void createGrnForItemOnDate(
      UUID orgId,
      UUID branchId,
      UUID supplierId,
      UUID itemId,
      int qty,
      LocalDate receivedDate,
      ZoneId zone)
      throws Exception {
    String body =
        """
        {"branchId":"%s","supplierId":"%s","lines":[{"itemId":"%s","qty":%d,"receivedUnitCost":80.00}]}
        """
            .formatted(branchId, supplierId, itemId, qty);
    MvcResult grnResult =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes")
                    .with(operatorJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    String grnJson = grnResult.getResponse().getContentAsString();
    UUID grnId = UUID.fromString(objectMapper.readTree(grnJson).get("id").asText());
    String receivedAt = receivedDate.atTime(12, 0).atZone(zone).toInstant().toString();
    String patchBody =
        "{\"supplierId\":\""
            + supplierId
            + "\",\"receivedAt\":\""
            + receivedAt
            + "\",\"lines\":[{\"itemId\":\""
            + itemId
            + "\",\"qty\":"
            + qty
            + ",\"receivedUnitCost\":80.00}]}";
    mockMvc
        .perform(
            patch("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes/" + grnId)
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(patchBody))
        .andExpect(status().isOk());
  }
}
