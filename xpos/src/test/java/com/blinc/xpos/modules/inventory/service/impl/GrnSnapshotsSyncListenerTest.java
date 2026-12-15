package com.blinc.xpos.modules.inventory.service.impl;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;

import com.blinc.xpos.modules.inventory.service.StdStockCountService;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class GrnSnapshotsSyncListenerTest {

  @Mock private StdStockCountService stdStockCountService;

  @Test
  void delegatesEventToSyncSnapshotsForDate() {
    GrnSnapshotsSyncListener listener = new GrnSnapshotsSyncListener(stdStockCountService);
    UUID orgId = UUID.randomUUID();
    UUID branchId = UUID.randomUUID();
    LocalDate date = LocalDate.of(2026, 12, 15);

    listener.onGrnSnapshotsSync(new GrnSnapshotsSyncEvent(orgId, branchId, date));

    verify(stdStockCountService).syncSnapshotsForDate(orgId, branchId, date);
  }

  @Test
  void catchesExceptionsSoAsyncFailuresDoNotPropagate() {
    GrnSnapshotsSyncListener listener = new GrnSnapshotsSyncListener(stdStockCountService);
    UUID orgId = UUID.randomUUID();
    UUID branchId = UUID.randomUUID();
    LocalDate date = LocalDate.of(2026, 12, 15);

    doThrow(new RuntimeException("db timeout"))
        .when(stdStockCountService)
        .syncSnapshotsForDate(orgId, branchId, date);

    assertDoesNotThrow(
        () -> listener.onGrnSnapshotsSync(new GrnSnapshotsSyncEvent(orgId, branchId, date)));
  }
}
