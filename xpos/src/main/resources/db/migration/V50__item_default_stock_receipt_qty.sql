ALTER TABLE item
    ADD COLUMN IF NOT EXISTS default_stock_receipt_qty NUMERIC(14, 3);
