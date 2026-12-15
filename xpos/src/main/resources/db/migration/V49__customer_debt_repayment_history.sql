-- Append-only ledger of customer debt repayments (tracks exact before/after balances per debt & customer total).
CREATE TABLE IF NOT EXISTS customer_debt_repayment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES org(id),
    branch_id UUID NOT NULL REFERENCES branch(id),
    customer_id UUID NOT NULL REFERENCES customer(id),
    debt_id UUID NOT NULL REFERENCES customer_debt(id),
    payment_batch_id UUID NOT NULL,
    settlement_mode TEXT NOT NULL,
    payment_amount NUMERIC(12, 2) NOT NULL CHECK (payment_amount > 0),
    debt_balance_before NUMERIC(12, 2) NOT NULL CHECK (debt_balance_before >= 0),
    debt_balance_after NUMERIC(12, 2) NOT NULL CHECK (debt_balance_after >= 0),
    customer_total_before NUMERIC(12, 2) NOT NULL CHECK (customer_total_before >= 0),
    customer_total_after NUMERIC(12, 2) NOT NULL CHECK (customer_total_after >= 0),
    currency TEXT NOT NULL DEFAULT 'KES',
    paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    recorded_by UUID NOT NULL REFERENCES staff_user(id),
    notes TEXT
);

CREATE INDEX IF NOT EXISTS ix_debt_repayment_org_branch_paid
    ON customer_debt_repayment (org_id, branch_id, paid_at DESC);

CREATE INDEX IF NOT EXISTS ix_debt_repayment_org_branch_customer_paid
    ON customer_debt_repayment (org_id, branch_id, customer_id, paid_at DESC);

CREATE INDEX IF NOT EXISTS ix_debt_repayment_debt_paid
    ON customer_debt_repayment (debt_id, paid_at DESC);

CREATE INDEX IF NOT EXISTS ix_debt_repayment_batch
    ON customer_debt_repayment (payment_batch_id);
