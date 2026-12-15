package com.blinc.xpos.api.v1.admin.reporting;

import static com.blinc.xpos.TestJwtFactory.adminJwt;
import static com.blinc.xpos.TestJwtFactory.operatorJwt;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.blinc.xpos.AbstractIntegrationTest;
import com.blinc.xpos.api.v1.admin.organization.dto.OrgCreateRequest;
import com.blinc.xpos.api.v1.admin.organization.dto.OrgResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class RevenueDashboardAdminControllerIT extends AbstractIntegrationTest {

  @Autowired private MockMvc mockMvc;
  @Autowired private ObjectMapper objectMapper;

  @Test
  void getRevenueDashboardReturnsSummaryAndTrend() throws Exception {
    UUID orgId = createOrg("Revenue Dashboard Org A");
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/revenue-dashboard"
                    + "?startDate=2025-02-01&endDate=2025-02-28")
                .with(adminJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.summary.orgId").value(orgId.toString()))
        .andExpect(jsonPath("$.summary.branchId").value(branchId.toString()))
        .andExpect(jsonPath("$.summary.startDate").value("2025-02-01"))
        .andExpect(jsonPath("$.summary.endDate").value("2025-02-28"))
        .andExpect(jsonPath("$.summary.revenueTotal").value(0))
        .andExpect(jsonPath("$.summary.taxTotal").value(0))
        .andExpect(jsonPath("$.summary.cogsTotal").value(0))
        .andExpect(jsonPath("$.summary.expenseTotal").value(0))
        .andExpect(jsonPath("$.summary.netProfit").value(0))
        .andExpect(jsonPath("$.summary.saleCount").value(0))
        .andExpect(jsonPath("$.trend").isArray())
        .andExpect(jsonPath("$.trend.length()").value(0));
  }

  @Test
  void getRevenueDashboardOtherOrgBranchReturns404() throws Exception {
    UUID orgId = createOrg("Revenue Dashboard Org B");
    UUID otherOrgId = createOrg("Revenue Dashboard Org C");
    UUID businessId = createBusiness(otherOrgId);
    UUID otherBranchId = createBranch(otherOrgId, businessId);

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/"
                    + orgId
                    + "/branches/"
                    + otherBranchId
                    + "/revenue-dashboard?startDate=2025-02-01&endDate=2025-02-28")
                .with(adminJwt()))
        .andExpect(status().isNotFound());
  }

  @Test
  void getRevenueDashboardEndBeforeStartReturns400() throws Exception {
    UUID orgId = createOrg("Revenue Dashboard Org D");
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/revenue-dashboard"
                    + "?startDate=2025-02-28&endDate=2025-02-01")
                .with(adminJwt()))
        .andExpect(status().isBadRequest());
  }

  @Test
  void getRevenueDashboardMissingStartDateReturns400() throws Exception {
    UUID orgId = createOrg("Revenue Dashboard Org E");
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);

    mockMvc
        .perform(
            get("/api/v1/admin/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/revenue-dashboard"
                    + "?endDate=2025-02-28")
                .with(adminJwt()))
        .andExpect(status().isBadRequest());
  }

  @Test
  void backdatedStockTakingSalesShowOnYesterdayNotToday() throws Exception {
    UUID orgId = createOrg("Revenue Dashboard Backdate Org");
    UUID businessId = createBusiness(orgId);
    UUID branchId = createBranch(orgId, businessId);
    UUID terminalId = createTerminal(orgId, branchId);
    UUID staffUserId = createStaffUser(orgId);
    assignStaffToBranch(orgId, staffUserId, branchId);
    UUID supplierId = createSupplier(orgId);
    UUID itemId = createItem(orgId);

    ZoneId zone = ZoneId.of("Africa/Nairobi");
    LocalDate today = LocalDate.now(zone);
    LocalDate yesterday = today.minusDays(1);

    // Receive 5 units yesterday (cost 80 each), sell 3 (selling price 100 each)
    createGrnForItemOnDate(orgId, branchId, supplierId, itemId, 5, yesterday, zone);
    String stdBase =
        "/api/v1/operator/orgs/" + orgId + "/branches/" + branchId + "/std-stock-count";
    mockMvc
        .perform(
            put(stdBase)
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(
                    """
                    {"date":"%s","outletId":"%s","counts":[{"itemId":"%s","closingStock":2}]}
                    """
                        .formatted(yesterday, branchId, itemId)))
        .andExpect(status().isOk());

    mockMvc
        .perform(
            post(stdBase + "/record-sales")
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(
                    """
                    {"date":"%s","terminalId":"%s"}
                    """
                        .formatted(yesterday, terminalId)))
        .andExpect(status().isCreated());

    // Yesterday's Revenue & P&L shows revenue 300, COGS 240, profit 60
    mockMvc
        .perform(
            get("/api/v1/admin/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/revenue-dashboard?startDate="
                    + yesterday
                    + "&endDate="
                    + yesterday)
                .with(adminJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.summary.revenueTotal").value(300.0))
        .andExpect(jsonPath("$.summary.cogsTotal").value(240.0))
        .andExpect(jsonPath("$.summary.netProfit").value(60.0))
        .andExpect(jsonPath("$.summary.saleCount").value(1))
        .andExpect(jsonPath("$.trend.length()").value(1))
        .andExpect(jsonPath("$.trend[0].date").value(yesterday.toString()));

    // Today's Revenue & P&L must be 0
    mockMvc
        .perform(
            get("/api/v1/admin/orgs/"
                    + orgId
                    + "/branches/"
                    + branchId
                    + "/revenue-dashboard?startDate="
                    + today
                    + "&endDate="
                    + today)
                .with(adminJwt()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.summary.revenueTotal").value(0))
        .andExpect(jsonPath("$.summary.cogsTotal").value(0))
        .andExpect(jsonPath("$.summary.netProfit").value(0))
        .andExpect(jsonPath("$.summary.saleCount").value(0))
        .andExpect(jsonPath("$.trend.length()").value(0));
  }

  private UUID createTerminal(UUID orgId, UUID branchId) throws Exception {
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/branches/" + branchId + "/terminals")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content("{\"terminalCode\":\"T1\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
  }

  private UUID createStaffUser(UUID orgId) throws Exception {
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/staff-users")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content("{\"iamUserId\":\"operator\",\"username\":\"operator\"}"))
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
    MvcResult tpResult =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/tax-profiles")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(
                        """
                        {"name":"VAT Standard %s","vatCategory":"STANDARD",\
                        "serviceChargeRate":0,"levyRate":0}
                        """
                            .formatted(UUID.randomUUID())))
            .andExpect(status().isCreated())
            .andReturn();
    UUID taxProfileId =
        UUID.fromString(
            objectMapper.readTree(tpResult.getResponse().getContentAsString()).get("id").asText());
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/items")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(
                        """
                        {"name":"Backdate Item","itemType":"STOCK","taxProfileId":"%s",\
                        "trackInventory":true,"active":true,\
                        "buyingPrice":80.00,"defaultSellingPrice":100.00,"visibleInPos":true}
                        """
                            .formatted(taxProfileId)))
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
                    .content("{\"name\":\"Supplier\"}"))
            .andExpect(status().isCreated())
            .andReturn();
    return UUID.fromString(
        objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText());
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
    MvcResult grnResult =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes")
                    .with(operatorJwt())
                    .contentType(APPLICATION_JSON)
                    .content(
                        """
                        {"branchId":"%s","supplierId":"%s","lines":[{"itemId":"%s","qty":%d,"receivedUnitCost":80.00}]}
                        """
                            .formatted(branchId, supplierId, itemId, qty)))
            .andExpect(status().isCreated())
            .andReturn();
    UUID grnId =
        UUID.fromString(
            objectMapper.readTree(grnResult.getResponse().getContentAsString()).get("id").asText());
    String receivedAt = receivedDate.atTime(12, 0).atZone(zone).toInstant().toString();
    mockMvc
        .perform(
            patch("/api/v1/admin/orgs/" + orgId + "/goods-receipt-notes/" + grnId)
                .with(operatorJwt())
                .contentType(APPLICATION_JSON)
                .content(
                    """
                    {"supplierId":"%s","receivedAt":"%s","lines":[{"itemId":"%s","qty":%d,"receivedUnitCost":80.00}]}
                    """
                        .formatted(supplierId, receivedAt, itemId, qty)))
        .andExpect(status().isOk());
  }

  private UUID createOrg(String name) throws Exception {
    String uniqueName = name + " " + UUID.randomUUID().toString().substring(0, 8);
    String body = objectMapper.writeValueAsString(new OrgCreateRequest(uniqueName));
    MvcResult result =
        mockMvc
            .perform(
                post("/api/v1/admin/orgs")
                    .with(adminJwt())
                    .contentType(APPLICATION_JSON)
                    .content(body))
            .andExpect(status().isCreated())
            .andReturn();
    return objectMapper
        .readValue(result.getResponse().getContentAsString(), OrgResponse.class)
        .id();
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
    String body =
        "{\"businessId\":\""
            + businessId
            + "\",\"name\":\"B1\","
            + "\"timezone\":\"Africa/Nairobi\",\"currency\":\"KES\"}";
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
}
