package com.blinc.xpos.modules.inventory.service.impl;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.blinc.xpos.modules.catalog.domain.Item;
import com.blinc.xpos.modules.catalog.service.ItemService;
import com.blinc.xpos.modules.catalog.service.UomService;
import com.blinc.xpos.modules.inventory.domain.GoodsReceiptNote;
import com.blinc.xpos.modules.inventory.domain.GrnLine;
import com.blinc.xpos.modules.inventory.domain.StockMovement;
import com.blinc.xpos.modules.inventory.domain.Supplier;
import com.blinc.xpos.modules.inventory.repository.GoodsReceiptNoteRepository;
import com.blinc.xpos.modules.inventory.repository.GrnLineRepository;
import com.blinc.xpos.modules.inventory.repository.StockMovementRepository;
import com.blinc.xpos.modules.inventory.service.GoodsReceiptNoteService.GrnLineRequest;
import com.blinc.xpos.modules.inventory.service.InventoryItemService;
import com.blinc.xpos.modules.inventory.service.PurchaseOrderService;
import com.blinc.xpos.modules.inventory.service.StdStockCountService;
import com.blinc.xpos.modules.inventory.service.SupplierService;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Org;
import com.blinc.xpos.modules.organization.domain.StaffUser;
import com.blinc.xpos.modules.organization.service.BranchService;
import com.blinc.xpos.modules.organization.service.StaffUserService;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class GoodsReceiptNoteServiceImplTest {

  @Mock private GoodsReceiptNoteRepository grnRepository;
  @Mock private GrnLineRepository grnLineRepository;
  @Mock private StockMovementRepository stockMovementRepository;
  @Mock private InventoryItemService inventoryItemService;
  @Mock private BranchService branchService;
  @Mock private SupplierService supplierService;
  @Mock private PurchaseOrderService purchaseOrderService;
  @Mock private StaffUserService staffUserService;
  @Mock private ItemService itemService;
  @Mock private UomService uomService;
  @Mock private StdStockCountService stdStockCountService;
  @Mock private ApplicationEventPublisher eventPublisher;

  private final Clock clock = Clock.fixed(Instant.parse("2026-12-15T10:00:00Z"), ZoneId.of("UTC"));
  private GoodsReceiptNoteServiceImpl service;

  private UUID orgId;
  private UUID branchId;
  private UUID supplierId;
  private UUID staffUserId;
  private Org org;
  private Branch branch;
  private Supplier supplier;
  private StaffUser staffUser;

  @BeforeEach
  void setUp() {
    service =
        new GoodsReceiptNoteServiceImpl(
            grnRepository,
            grnLineRepository,
            stockMovementRepository,
            inventoryItemService,
            branchService,
            supplierService,
            purchaseOrderService,
            staffUserService,
            itemService,
            uomService,
            stdStockCountService,
            eventPublisher,
            clock);
    orgId = UUID.randomUUID();
    branchId = UUID.randomUUID();
    supplierId = UUID.randomUUID();
    staffUserId = UUID.randomUUID();

    org = new Org();
    org.setId(orgId);
    branch = new Branch();
    branch.setId(branchId);
    branch.setOrg(org);
    branch.setTimezone("Africa/Nairobi");
    supplier = new Supplier();
    supplier.setId(supplierId);
    staffUser = new StaffUser();
    staffUser.setId(staffUserId);
  }

  @Test
  @SuppressWarnings("unchecked")
  void createWith20LinesBatchesReadsWritesAndPublishesAsyncSyncEvent() {
    when(branchService.require(orgId, branchId)).thenReturn(branch);
    when(supplierService.require(orgId, supplierId)).thenReturn(supplier);
    when(staffUserService.require(orgId, staffUserId)).thenReturn(staffUser);
    when(grnRepository.findActiveWithoutPoForMergeSameDay(
            eq(orgId),
            eq(branchId),
            eq(supplierId),
            any(Instant.class),
            any(Instant.class),
            any(Pageable.class)))
        .thenReturn(List.of());
    when(grnRepository.save(any(GoodsReceiptNote.class)))
        .thenAnswer(
            inv -> {
              GoodsReceiptNote saved = inv.getArgument(0);
              if (saved.getId() == null) {
                saved.setId(UUID.randomUUID());
              }
              return saved;
            });

    Map<UUID, Item> itemsById = new HashMap<>();
    List<GrnLineRequest> requests = new ArrayList<>();
    for (int i = 0; i < 20; i++) {
      UUID itemId = UUID.randomUUID();
      Item item = new Item();
      item.setId(itemId);
      item.setName("Item " + i);
      item.setBuyingPrice(new BigDecimal("100.00"));
      itemsById.put(itemId, item);
      requests.add(new GrnLineRequest(itemId, new BigDecimal("5"), null, new BigDecimal("100.00")));
    }
    when(itemService.requireActiveBatch(eq(orgId), any(Collection.class))).thenReturn(itemsById);

    service.create(orgId, branchId, supplierId, null, staffUserId, null, requests);

    verify(itemService, times(1)).requireActiveBatch(eq(orgId), any(Collection.class));
    verify(itemService, never()).requireActive(any(), any());

    ArgumentCaptor<List<GrnLine>> linesCaptor = ArgumentCaptor.forClass(List.class);
    verify(grnLineRepository, times(1)).saveAll(linesCaptor.capture());
    assertEquals(20, linesCaptor.getValue().size());

    ArgumentCaptor<List<StockMovement>> movCaptor = ArgumentCaptor.forClass(List.class);
    verify(stockMovementRepository, times(1)).saveAll(movCaptor.capture());
    assertEquals(20, movCaptor.getValue().size());

    ArgumentCaptor<Map<UUID, BigDecimal>> invCaptor = ArgumentCaptor.forClass(Map.class);
    verify(inventoryItemService, times(1))
        .incrementOnHandBatch(eq(orgId), eq(branchId), invCaptor.capture());
    assertEquals(20, invCaptor.getValue().size());
    verify(inventoryItemService, never()).incrementOnHand(any(), any(), any(), any());

    ArgumentCaptor<GrnSnapshotsSyncEvent> eventCaptor =
        ArgumentCaptor.forClass(GrnSnapshotsSyncEvent.class);
    verify(eventPublisher, times(1)).publishEvent(eventCaptor.capture());
    assertEquals(orgId, eventCaptor.getValue().orgId());
    assertEquals(branchId, eventCaptor.getValue().branchId());
    assertEquals(LocalDate.of(2026, 12, 15), eventCaptor.getValue().businessDate());
    verify(stdStockCountService, never()).syncSnapshotsForDate(any(), any(), any());
  }

  @Test
  void createWithAsyncDisabledRunsSnapshotSyncInline() {
    service.setAsyncGrnSync(false);
    when(branchService.require(orgId, branchId)).thenReturn(branch);
    when(supplierService.require(orgId, supplierId)).thenReturn(supplier);
    when(staffUserService.require(orgId, staffUserId)).thenReturn(staffUser);
    when(grnRepository.findActiveWithoutPoForMergeSameDay(
            eq(orgId),
            eq(branchId),
            eq(supplierId),
            any(Instant.class),
            any(Instant.class),
            any(Pageable.class)))
        .thenReturn(List.of());
    when(grnRepository.save(any(GoodsReceiptNote.class)))
        .thenAnswer(
            inv -> {
              GoodsReceiptNote saved = inv.getArgument(0);
              saved.setId(UUID.randomUUID());
              return saved;
            });

    UUID itemId = UUID.randomUUID();
    Item item = new Item();
    item.setId(itemId);
    item.setName("Item 1");
    item.setBuyingPrice(new BigDecimal("50.00"));
    when(itemService.requireActiveBatch(eq(orgId), any(Collection.class)))
        .thenReturn(Map.of(itemId, item));

    service.create(
        orgId,
        branchId,
        supplierId,
        null,
        staffUserId,
        null,
        List.of(new GrnLineRequest(itemId, new BigDecimal("2"), null, new BigDecimal("50.00"))));

    verify(stdStockCountService, times(1))
        .syncSnapshotsForDate(orgId, branchId, LocalDate.of(2026, 12, 15));
    verify(eventPublisher, never()).publishEvent(any());
  }

  @Test
  @SuppressWarnings("unchecked")
  void mergeIntoExistingGrnBatchesUpdatesAndNewLines() {
    UUID existingGrnId = UUID.randomUUID();
    GoodsReceiptNote existingGrn = new GoodsReceiptNote();
    existingGrn.setId(existingGrnId);
    existingGrn.setOrg(org);
    existingGrn.setBranch(branch);
    existingGrn.setSupplier(supplier);
    existingGrn.setReceivedBy(staffUser);

    UUID itemId1 = UUID.randomUUID();
    Item item1 = new Item();
    item1.setId(itemId1);
    item1.setName("Existing Item");
    item1.setBuyingPrice(new BigDecimal("100.00"));

    UUID itemId2 = UUID.randomUUID();
    Item item2 = new Item();
    item2.setId(itemId2);
    item2.setName("New Item");
    item2.setBuyingPrice(new BigDecimal("200.00"));

    GrnLine existingLine = new GrnLine();
    existingLine.setId(UUID.randomUUID());
    existingLine.setOrg(org);
    existingLine.setGrn(existingGrn);
    existingLine.setItem(item1);
    existingLine.setQty(new BigDecimal("3"));
    existingLine.setReceivedUnitCost(new BigDecimal("100.00"));

    when(branchService.require(orgId, branchId)).thenReturn(branch);
    when(supplierService.require(orgId, supplierId)).thenReturn(supplier);
    when(staffUserService.require(orgId, staffUserId)).thenReturn(staffUser);
    when(grnRepository.findActiveWithoutPoForMergeSameDay(
            eq(orgId),
            eq(branchId),
            eq(supplierId),
            any(Instant.class),
            any(Instant.class),
            any(Pageable.class)))
        .thenReturn(List.of(existingGrn));
    when(grnRepository.findByIdAndOrgIdWithAssociations(existingGrnId, orgId))
        .thenReturn(java.util.Optional.of(existingGrn));
    when(grnLineRepository.findByGrnIdOrderByCreatedAt(existingGrnId))
        .thenReturn(List.of(existingLine));
    when(itemService.requireActiveBatch(eq(orgId), any(Collection.class)))
        .thenReturn(Map.of(itemId1, item1, itemId2, item2));

    service.create(
        orgId,
        branchId,
        supplierId,
        null,
        staffUserId,
        null,
        List.of(
            new GrnLineRequest(itemId1, new BigDecimal("4"), null, new BigDecimal("100.00")),
            new GrnLineRequest(itemId2, new BigDecimal("6"), null, new BigDecimal("200.00"))));

    assertEquals(new BigDecimal("7"), existingLine.getQty());
    ArgumentCaptor<List<GrnLine>> savedLines = ArgumentCaptor.forClass(List.class);
    verify(grnLineRepository, times(1)).saveAll(savedLines.capture());
    assertEquals(2, savedLines.getValue().size());
    verify(inventoryItemService, times(1))
        .incrementOnHandBatch(
            eq(orgId),
            eq(branchId),
            eq(Map.of(itemId1, new BigDecimal("4"), itemId2, new BigDecimal("6"))));
  }
}
