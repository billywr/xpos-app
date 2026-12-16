-- Performance indexes for stock-count sales recording and daily sales aggregation
CREATE INDEX IF NOT EXISTS idx_stock_movement_latest_in_cost
    ON stock_movement (org_id, branch_id, movement_type, item_id, created_at DESC)
    WHERE unit_cost IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sale_org_branch_status_business_date
    ON sale (org_id, branch_id, status, business_date);

CREATE INDEX IF NOT EXISTS idx_sale_line_sale_item
    ON sale_line (sale_id, item_id);
