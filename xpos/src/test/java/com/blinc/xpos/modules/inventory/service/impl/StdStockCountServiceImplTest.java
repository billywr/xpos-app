package com.blinc.xpos.modules.inventory.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeast;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.blinc.xpos.modules.auditvault.service.AuditLogService;
import com.blinc.xpos.modules.catalog.domain.Item;
import com.blinc.xpos.modules.catalog.repository.ItemRepository;
import com.blinc.xpos.modules.inventory.domain.StdStockCountSnapshot;
import com.blinc.xpos.modules.inventory.dto.StdStockCountCountDto;
import com.blinc.xpos.modules.inventory.dto.StdStockCountRowDto;
import com.blinc.xpos.modules.inventory.dto.StdStockCountSaveRequest;
import com.blinc.xpos.modules.inventory.dto.StdStockCountSheetDto;
import com.blinc.xpos.modules.inventory.repository.GrnLineRepository;
import com.blinc.xpos.modules.inventory.repository.StdStockCountSnapshotRepository;
import com.blinc.xpos.modules.inventory.repository.StockMovementRepository;
import com.blinc.xpos.modules.inventory.service.InventoryItemService;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.service.BranchService;
import com.blinc.xpos.modules.organization.service.StaffUserService;
import com.blinc.xpos.modules.sales.repository.SaleLineRepository;
import com.blinc.xpos.modules.sales.service.SalesRecordingService;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class StdStockCountServiceImplTest {

  @Mock private StdStockCountSnapshotRepository snapshotRepository;
  @Mock private GrnLineRepository grnLineRepository;
  @Mock private StockMovementRepository stockMovementRepository;
  @Mock private ItemRepository itemRepository;
  @Mock private BranchService branchService;
  @Mock private SalesRecordingService salesRecordingService;
  @Mock private SaleLineRepository saleLineRepository;
  @Mock private InventoryItemService inventoryItemService;
  @Mock private StaffUserService staffUserService;
  @Mock private AuditLogService auditLogService;
  @Mock private EntityManager entityManager;

  private final Clock clock =
      Clock.fixed(Instant.parse("2026-12-15T06:50:00Z"), ZoneId.of("Africa/Nairobi"));

  private StdStockCountServiceImpl service;

  private UUID orgId;
  private UUID branchId;
  private Branch branch;
  private Item itemLower;
  private Item itemHigher;

  @BeforeEach
  void setUp() {
    service =
        new StdStockCountServiceImpl(
            snapshotRepository,
            grnLineRepository,
            stockMovementRepository,
            itemRepository,
            branchService,
            salesRecordingService,
            saleLineRepository,
            inventoryItemService,
            staffUserService,
            auditLogService,
            clock,
            entityManager);

    orgId = UUID.randomUUID();
    branchId = UUID.randomUUID();
    Org org = new Org();
    org.setId(orgId);
    branch = new Branch();
    branch.setId(branchId);
    branch.setOrg(org);
    branch.setTimezone("Africa/Nairobi");

    itemLower = new Item();
    itemLower.setId(UUID.randomUUID());
    itemLower.setName("K.C 250ml");
    itemLower.setSku("KC-250");
    itemLower.setDefaultSellingPrice(new BigDecimal("350"));

    itemHigher = new Item();
    itemHigher.setId(UUID.randomUUID());
    itemHigher.setName("KEG");
    itemHigher.setSku("KEG-01");
    itemHigher.setDefaultSellingPrice(new BigDecimal("158"));

    lenient().when(branchService.require(orgId, branchId)).thenReturn(branch);
    lenient()
        .when(itemRepository.findActiveWithSellingPriceByOrgId(orgId))
        .thenReturn(List.of(itemLower, itemHigher));
    lenient()
        .when(saleLineRepository.sumAmountYieldByItemForOrgBranchSince(any(), any(), any(), any()))
        .thenReturn(List.of());
    lenient()
        .when(saleLineRepository.sumAmountYieldByItemForOrgBranch(any(), any()))
        .thenReturn(List.of());
    lenient()
        .when(
            grnLineRepository.findGrnLineQtyWithReceivedAtAndDateByBranchAndRange(
                any(), any(), any(), any()))
        .thenReturn(List.of());
    lenient()
        .when(
            stockMovementRepository.findStockTakePositiveAdjustRowsByBranchAndDateRange(
                any(), any(), any(), any()))
        .thenReturn(List.of());
    lenient()
        .when(
            saleLineRepository.sumQtyByItemForOrgBranchAndBusinessDates(
                any(), any(), anyCollection()))
        .thenReturn(List.of());
    lenient()
        .when(saleLineRepository.sumQtyByItemForOrgBranchAndBusinessDate(any(), any(), any()))
        .thenReturn(List.of());
  }

  @Test
  void getSheetAdjustsStaleTodayClosingUpAndDownWhenYesterdaySavedAfterToday() {
    LocalDate yesterday = LocalDate.of(2026, 12, 14);
    LocalDate today = LocalDate.of(2026, 12, 15);

    Instant todayAutoSyncedAt = Instant.parse("2026-12-15T03:00:00Z");
    Instant yesterdaySavedAt = Instant.parse("2026-12-15T03:45:00Z");

    // Yesterday saved AFTER today's auto-sync: itemLower = 12.75 (down from 13.25), itemHigher =
    // 118.75 (up from 47.3)
    StdStockCountSnapshot yLower = snapshot(itemLower, yesterday, "12.75", yesterdaySavedAt);
    StdStockCountSnapshot yHigher = snapshot(itemHigher, yesterday, "118.75", yesterdaySavedAt);

    StdStockCountSnapshot tLower = snapshot(itemLower, today, "13.25", todayAutoSyncedAt);
    StdStockCountSnapshot tHigher = snapshot(itemHigher, today, "47.30", todayAutoSyncedAt);

    when(snapshotRepository.findAllByBranchIdAndBusinessDate(branchId, today))
        .thenReturn(List.of(tLower, tHigher));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateBefore(branchId, today))
        .thenReturn(List.of(yLower, yHigher));

    StdStockCountSheetDto sheet = service.getSheet(orgId, branchId, today);
    StdStockCountRowDto lowerRow = findRow(sheet, itemLower.getId());
    StdStockCountRowDto higherRow = findRow(sheet, itemHigher.getId());

    assertEquals(0, new BigDecimal("12.75").compareTo(lowerRow.openingStock()));
    assertEquals(0, new BigDecimal("12.75").compareTo(lowerRow.closingStock()));
    assertEquals(0, new BigDecimal("118.75").compareTo(higherRow.openingStock()));
    assertEquals(0, new BigDecimal("118.75").compareTo(higherRow.closingStock()));
  }

  @Test
  void getSheetPreservesManualTodayCountSavedAfterYesterday() {
    LocalDate yesterday = LocalDate.of(2026, 12, 14);
    LocalDate today = LocalDate.of(2026, 12, 15);

    Instant yesterdaySavedAt = Instant.parse("2026-12-15T03:30:00Z");
    Instant todayManualSavedAt = Instant.parse("2026-12-15T04:00:00Z");

    StdStockCountSnapshot yHigher = snapshot(itemHigher, yesterday, "118.75", yesterdaySavedAt);
    StdStockCountSnapshot tHigher = snapshot(itemHigher, today, "47.30", todayManualSavedAt);

    when(snapshotRepository.findAllByBranchIdAndBusinessDate(branchId, today))
        .thenReturn(List.of(tHigher));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateBefore(branchId, today))
        .thenReturn(List.of(yHigher));

    StdStockCountSheetDto sheet = service.getSheet(orgId, branchId, today);
    StdStockCountRowDto higherRow = findRow(sheet, itemHigher.getId());

    assertEquals(0, new BigDecimal("118.75").compareTo(higherRow.openingStock()));
    assertEquals(0, new BigDecimal("47.30").compareTo(higherRow.closingStock()));
  }

  @Test
  void saveCountsOnYesterdayImmediatelySyncsExistingTodaySnapshots() {
    LocalDate yesterday = LocalDate.of(2026, 12, 14);
    LocalDate today = LocalDate.of(2026, 12, 15);
    Instant earlierToday = Instant.parse("2026-12-15T03:00:00Z");

    StdStockCountSnapshot tLower = snapshot(itemLower, today, "13.25", earlierToday);

    when(itemRepository.findAllByIdInAndOrgId(anyCollection(), eq(orgId)))
        .thenReturn(List.of(itemLower));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateAndItemIdIn(
            eq(branchId), eq(yesterday), anyCollection()))
        .thenReturn(List.of());
    when(snapshotRepository.findDistinctBusinessDatesAfter(branchId, yesterday))
        .thenReturn(List.of(today));

    // When getSheet(today) and saveCountsInternal(today) run inside autoSyncSnapshotsForDate
    when(snapshotRepository.findAllByBranchIdAndBusinessDate(branchId, today))
        .thenReturn(List.of(tLower));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateBefore(branchId, today))
        .thenReturn(List.of(snapshot(itemLower, yesterday, "12.75", Instant.now())));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateAndItemIdIn(
            eq(branchId), eq(today), anyCollection()))
        .thenReturn(List.of(tLower));

    StdStockCountSaveRequest request =
        new StdStockCountSaveRequest(
            yesterday,
            branchId,
            List.of(
                new StdStockCountCountDto(
                    itemLower.getId(), new BigDecimal("12.75"), Optional.empty())));

    service.saveCounts(orgId, branchId, UUID.randomUUID(), request);

    verify(snapshotRepository).findDistinctBusinessDatesAfter(branchId, yesterday);
    verify(snapshotRepository, atLeast(2)).saveAllAndFlush(any());
    assertEquals(0, new BigDecimal("12.75").compareTo(tLower.getClosingQty()));
  }

  @Test
  void getSheetAdjustsTodayClosingWhenBackdatedGrnAddedToYesterdayAfterTodaySync() {
    LocalDate twoDaysAgo = LocalDate.of(2026, 12, 13);
    LocalDate yesterday = LocalDate.of(2026, 12, 14);
    LocalDate today = LocalDate.of(2026, 12, 15);
    Instant twoDaysAgoSavedAt = Instant.parse("2026-12-13T20:00:00Z");
    Instant yesterdaySavedAt = Instant.parse("2026-12-14T20:00:00Z");
    Instant todaySyncedAt = Instant.parse("2026-12-15T03:00:00Z");
    Instant backdatedGrnCreatedAt = Instant.parse("2026-12-15T04:00:00Z");
    Instant yesterdayNoon = yesterday.atTime(12, 0).atZone(ZoneId.of("Africa/Nairobi")).toInstant();

    StdStockCountSnapshot prevHigher = snapshot(itemHigher, twoDaysAgo, "47.30", twoDaysAgoSavedAt);
    StdStockCountSnapshot yHigher = snapshot(itemHigher, yesterday, "47.30", yesterdaySavedAt);
    StdStockCountSnapshot tHigher = snapshot(itemHigher, today, "47.30", todaySyncedAt);

    when(snapshotRepository.findAllByBranchIdAndBusinessDate(branchId, today))
        .thenReturn(List.of(tHigher));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateBefore(branchId, today))
        .thenReturn(List.of(yHigher, prevHigher));
    when(grnLineRepository.findGrnLineQtyWithReceivedAtAndDateByBranchAndRange(
            any(), any(), any(), any()))
        .thenReturn(
            List.<Object[]>of(
                new Object[] {
                  itemHigher.getId(), backdatedGrnCreatedAt, new BigDecimal("50.00"), yesterdayNoon
                }));

    StdStockCountSheetDto sheet = service.getSheet(orgId, branchId, today);
    StdStockCountRowDto higherRow = findRow(sheet, itemHigher.getId());

    assertEquals(0, new BigDecimal("97.30").compareTo(higherRow.openingStock()));
    assertEquals(0, new BigDecimal("97.30").compareTo(higherRow.closingStock()));
  }

  @Test
  void saveCountsOnYesterdayDoesNotCreateSnapshotsForUnsavedItemsOnToday() {
    LocalDate yesterday = LocalDate.of(2026, 12, 14);
    LocalDate today = LocalDate.of(2026, 12, 15);
    Instant earlierToday = Instant.parse("2026-12-15T03:00:00Z");

    StdStockCountSnapshot tLower = snapshot(itemLower, today, "13.25", earlierToday);
    StdStockCountSnapshot yHigher = snapshot(itemHigher, yesterday, "50.00", Instant.now());

    when(itemRepository.findAllByIdInAndOrgId(anyCollection(), eq(orgId)))
        .thenReturn(List.of(itemLower));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateAndItemIdIn(
            eq(branchId), eq(yesterday), anyCollection()))
        .thenReturn(List.of());
    when(snapshotRepository.findDistinctBusinessDatesAfter(branchId, yesterday))
        .thenReturn(List.of(today));

    // Only tLower exists on today; itemHigher has no snapshot on today yet
    when(snapshotRepository.findAllByBranchIdAndBusinessDate(branchId, today))
        .thenReturn(List.of(tLower));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateBefore(branchId, today))
        .thenReturn(List.of(snapshot(itemLower, yesterday, "12.75", Instant.now()), yHigher));
    when(snapshotRepository.findAllByBranchIdAndBusinessDateAndItemIdIn(
            eq(branchId), eq(today), anyCollection()))
        .thenReturn(List.of(tLower));

    StdStockCountSaveRequest request =
        new StdStockCountSaveRequest(
            yesterday,
            branchId,
            List.of(
                new StdStockCountCountDto(
                    itemLower.getId(), new BigDecimal("12.75"), Optional.empty())));

    service.saveCounts(orgId, branchId, UUID.randomUUID(), request);

    // Only itemLower was saved on today (itemHigher was not looked up / force-created for today)
    verify(itemRepository, org.mockito.Mockito.times(2))
        .findAllByIdInAndOrgId(eq(java.util.Set.of(itemLower.getId())), eq(orgId));
    assertEquals(0, new BigDecimal("12.75").compareTo(tLower.getClosingQty()));
  }

  private static StdStockCountSnapshot snapshot(
      Item item, LocalDate date, String closing, Instant savedAt) {
    StdStockCountSnapshot s = new StdStockCountSnapshot();
    s.setId(UUID.randomUUID());
    s.setItem(item);
    s.setBusinessDate(date);
    s.setClosingQty(new BigDecimal(closing));
    s.setLastSavedAt(savedAt);
    s.setCreatedAt(savedAt);
    return s;
  }

  private static StdStockCountRowDto findRow(StdStockCountSheetDto sheet, UUID itemId) {
    return sheet.rows().stream().filter(r -> r.itemId().equals(itemId)).findFirst().orElseThrow();
  }
}
