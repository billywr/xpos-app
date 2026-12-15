package com.blinc.xpos.modules.inventory.service.impl;

import com.blinc.xpos.modules.inventory.service.StdStockCountService;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Runs standard stock count snapshot recomputation on a virtual thread after a GRN transaction
 * commits, so saving multi-line receipts returns immediately.
 */
@Component
public class GrnSnapshotsSyncListener {

  private static final Logger log = LoggerFactory.getLogger(GrnSnapshotsSyncListener.class);

  private final StdStockCountService stdStockCountService;

  public GrnSnapshotsSyncListener(StdStockCountService stdStockCountService) {
    this.stdStockCountService =
        Objects.requireNonNull(stdStockCountService, "stdStockCountService");
  }

  @Async
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void onGrnSnapshotsSync(GrnSnapshotsSyncEvent event) {
    try {
      stdStockCountService.syncSnapshotsForDate(
          event.orgId(), event.branchId(), event.businessDate());
    } catch (Exception ex) {
      log.error(
          "Async std-stock-count snapshot sync failed after GRN commit (orgId={}, branchId={}, businessDate={}): {}",
          event.orgId(),
          event.branchId(),
          event.businessDate(),
          ex.getMessage(),
          ex);
    }
  }
}
