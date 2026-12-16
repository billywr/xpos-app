package com.blinc.xpos.modules.sales.service;

import com.blinc.xpos.api.v1.operator.dto.ReceiptDetailResponse;
import com.blinc.xpos.modules.organization.domain.Branch;
import com.blinc.xpos.modules.organization.domain.Terminal;
import com.blinc.xpos.modules.sales.domain.Receipt;
import com.blinc.xpos.modules.sales.domain.Sale;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReceiptService {

  /**
   * Creates a receipt for a completed sale: allocates next receipt number and persists the receipt.
   * Caller must link receipt to sale and set sale status.
   */
  Receipt createForSale(Sale sale);

  /**
   * Creates {@code count} receipts in batch for a branch/terminal/businessDate, allocating receipt
   * numbers in one sequence update and persisting with {@code saveAll}.
   */
  List<Receipt> createForSales(Branch branch, Terminal terminal, LocalDate businessDate, int count);

  Optional<Receipt> getBySaleId(UUID orgId, UUID saleId);

  /**
   * Returns full receipt details for a sale (amounts, lines, tax breakdown, tenders). Empty if sale
   * has no receipt (e.g. not yet completed).
   */
  Optional<ReceiptDetailResponse> getDetailBySaleId(UUID orgId, UUID saleId);

  /** Records a reprint: increments reprintCount and sets printedAt. */
  void recordReprint(UUID orgId, UUID saleId);
}
