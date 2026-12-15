package com.blinc.xpos.modules.inventory.service.impl;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Domain event published when a GRN create/update/delete commits and standard stock count snapshots
 * need to be recomputed from {@code businessDate} forward.
 */
public record GrnSnapshotsSyncEvent(UUID orgId, UUID branchId, LocalDate businessDate) {}
