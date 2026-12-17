import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "@/store/slices/authSlice";
import orgContextReducer from "@/store/slices/orgContextSlice";
import cartReducer from "@/store/slices/cartSlice";
import { ToastProvider } from "@/contexts/ToastContext";
import {
  TableCustomizationContext,
  type TableCustomizationContextValue,
} from "@/contexts/TableCustomizationContext";
import { TABLE_REGISTRY } from "@/config/tableCustomizationRegistry";
import { DebtsAndExpensesPage } from "./DebtsAndExpensesPage";
import * as debtsApi from "@/api/debts";
import * as miscExpensesApi from "@/api/miscExpenses";

// Mock APIs called by DebtsAndExpensesPage
vi.mock("@/api/debts", () => ({
  fetchDebts: vi.fn().mockResolvedValue({ content: [], totalElements: 0, totalPages: 1 }),
  fetchGroupedDebts: vi.fn().mockResolvedValue([]),
  fetchDebtRepaymentHistory: vi.fn().mockResolvedValue({
    branchId: "branch-1",
    customerName: "Chris",
    customerPhone: null,
    debtId: null,
    totalOriginal: 0,
    totalRepaid: 0,
    currentOutstanding: 0,
    trackedRepaid: 0,
    untrackedLegacyRepaid: 0,
    dailyTotals: [],
    repayments: [],
  }),
  fetchBranchDebtRepayments: vi.fn().mockResolvedValue({
    branchId: "branch-1",
    customerName: null,
    customerPhone: null,
    debtId: null,
    totalOriginal: 0,
    totalRepaid: 0,
    currentOutstanding: 0,
    trackedRepaid: 0,
    untrackedLegacyRepaid: 0,
    dailyTotals: [],
    repayments: [],
  }),
  fetchDebtPendingTotal: vi.fn().mockResolvedValue({ totalPending: 0 }),
  createDebt: vi.fn().mockResolvedValue({}),
  updateDebt: vi.fn().mockResolvedValue({}),
  cancelDebt: vi.fn().mockResolvedValue({}),
  settleDebt: vi.fn().mockResolvedValue({}),
  settleCustomerDebtsBulkByName: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/api/miscExpenses", () => ({
  fetchMiscExpenses: vi.fn().mockResolvedValue({ content: [], totalElements: 0, totalPages: 1 }),
  fetchGroupedExpenses: vi.fn().mockResolvedValue([]),
  fetchExpenseCategories: vi.fn().mockResolvedValue([]),
  createMiscExpense: vi.fn().mockResolvedValue({}),
  createMiscExpensesBatch: vi.fn().mockResolvedValue([{}]),
  updateMiscExpense: vi.fn().mockResolvedValue({}),
  cancelMiscExpense: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/api/me", () => ({
  fetchMe: vi.fn().mockResolvedValue({
    username: "cashier1",
    profile: { displayName: "Cashier One" },
  }),
}));

vi.mock("@/api/items", () => ({
  fetchAllOrgItems: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/api/customers", () => ({
  createCustomer: vi.fn().mockResolvedValue({}),
}));

function renderPage(
  props: Parameters<typeof DebtsAndExpensesPage>[0] = {},
  initialUrl = "/debts"
) {
  const store = configureStore({
    reducer: {
      auth: authReducer,
      orgContext: orgContextReducer,
      cart: cartReducer,
    },
    preloadedState: {
      auth: {
        token: "test-token",
        iamUserId: "user-1",
        username: "testuser",
        expiresAt: null,
        refreshToken: null,
        roles: ["OPERATOR"],
      },
      orgContext: {
        orgId: "org-1",
        branchId: "branch-1",
        terminalId: "term-1",
        orgName: "Stone Pub",
        branchName: "Stone Pub Branch",
        terminalName: "T1",
      },
    },
  });

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialUrl]}>
            <DebtsAndExpensesPage {...props} />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe("DebtsAndExpensesPage page header and title", () => {
  it("renders page title and header by default for operators", () => {
    renderPage();
    const heading = screen.getByRole("heading", { name: /debts & expenses/i });
    expect(heading).toBeInTheDocument();
  });

  it("hides page header when hideHeader prop is true (e.g. inside admin wrapper)", () => {
    renderPage({ hideHeader: true });
    const heading = screen.queryByRole("heading", { name: /debts & expenses/i });
    expect(heading).not.toBeInTheDocument();
  });

  it("renders page title even when org or branch context is missing", () => {
    renderPage({ orgId: "", branchId: "" });
    const heading = screen.getByRole("heading", { name: /debts & expenses/i });
    expect(heading).toBeInTheDocument();
    expect(
      screen.getByText(/select organization and branch to manage debts and expenses/i)
    ).toBeInTheDocument();
  });
});

describe("DebtsAndExpensesPage tab persistence", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it("defaults to expenses tab when no query or storage exists", () => {
    renderPage({}, "/debts");
    const expensesTab = screen.getByRole("tab", { name: /expenses/i });
    expect(expensesTab).toHaveAttribute("aria-selected", "true");
  });

  it("opens debts tab when ?tab=debts is in URL", () => {
    renderPage({}, "/debts?tab=debts");
    const debtsTab = screen.getByRole("tab", { name: /debts/i });
    expect(debtsTab).toHaveAttribute("aria-selected", "true");
  });

  it("opens utilities tab when ?tab=utilities is in URL", () => {
    renderPage({}, "/debts?tab=utilities");
    const utilitiesTab = screen.getByRole("tab", { name: /utilities/i });
    expect(utilitiesTab).toHaveAttribute("aria-selected", "true");
  });

  it("switches tabs and updates active state on click", () => {
    renderPage({}, "/debts");
    const debtsTab = screen.getByRole("tab", { name: /debts/i });
    fireEvent.click(debtsTab);
    expect(debtsTab).toHaveAttribute("aria-selected", "true");
    expect(sessionStorage.getItem("xpos-tab:debts-expenses")).toBe("debts");
  });

  it("defaults Incurred by to the first dropdown option when opening the expense form", () => {
    renderPage({}, "/debts");
    // On expenses tab by default, click Record button
    const recordBtn = screen.getByRole("button", { name: /record/i });
    fireEvent.click(recordBtn);

    const incurredByInput = document.getElementById("expIncurredBy") as HTMLInputElement;
    expect(incurredByInput).toBeInTheDocument();
    // Default preset list sorted: "Cashier", "Manager", "Owner"
    expect(incurredByInput.value).toBe("Cashier");
  });
});

describe("DebtsAndExpensesPage debt repayment history", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("opens repayment history drawer from a settled debt row and toggles single-debt scope", async () => {
    const settledDebt: debtsApi.CustomerDebtResponse = {
      id: "debt-1",
      customerId: "cust-1",
      customerName: "Chris",
      customerPhone: null,
      saleId: null,
      amount: 400,
      amountSettled: 400,
      outstanding: 0,
      currency: "KES",
      dueDate: null,
      status: "CLOSED",
      notes: null,
      issuedBy: "Brayo",
      createdByStaffUserId: "staff-1",
      createdAt: "2026-12-14T10:00:00Z",
    };
    vi.mocked(debtsApi.fetchDebts).mockResolvedValue({
      content: [settledDebt],
      totalElements: 1,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true,
    });
    vi.mocked(debtsApi.fetchBranchDebtRepayments).mockResolvedValue({
      branchId: "branch-1",
      customerName: "Chris",
      customerPhone: null,
      debtId: null,
      totalOriginal: 1000,
      totalRepaid: 400,
      currentOutstanding: 600,
      trackedRepaid: 400,
      untrackedLegacyRepaid: 0,
      dailyTotals: [
        {
          date: "2026-12-15",
          totalRepaid: 400,
          paymentCount: 1,
          customerTotalBeforeFirstPayment: 1000,
          customerTotalAfterLastPayment: 600,
        },
      ],
      repayments: [
        {
          id: "rep-1",
          paymentBatchId: "batch-1",
          debtId: "debt-1",
          customerId: "cust-1",
          customerName: "Chris",
          customerPhone: null,
          settlementMode: "SINGLE",
          paymentAmount: 400,
          debtOriginalAmount: 400,
          debtBalanceBefore: 400,
          debtBalanceAfter: 0,
          customerTotalBefore: 1000,
          customerTotalAfter: 600,
          currency: "KES",
          paidAt: "2026-12-15T11:00:00Z",
          paidDate: "2026-12-15",
          recordedByStaffUserId: "staff-1",
          recordedByName: "cashier1",
          debtCreatedAt: "2026-12-14T10:00:00Z",
          debtNotes: null,
          notes: null,
        },
      ],
    });
    vi.mocked(debtsApi.fetchDebtRepaymentHistory).mockResolvedValue({
      branchId: "branch-1",
      customerName: "Chris",
      customerPhone: null,
      debtId: "debt-1",
      totalOriginal: 400,
      totalRepaid: 400,
      currentOutstanding: 0,
      trackedRepaid: 400,
      untrackedLegacyRepaid: 0,
      dailyTotals: [
        {
          date: "2026-12-15",
          totalRepaid: 400,
          paymentCount: 1,
          customerTotalBeforeFirstPayment: 1000,
          customerTotalAfterLastPayment: 600,
        },
      ],
      repayments: [
        {
          id: "rep-1",
          paymentBatchId: "batch-1",
          debtId: "debt-1",
          customerId: "cust-1",
          customerName: "Chris",
          customerPhone: null,
          settlementMode: "SINGLE",
          paymentAmount: 400,
          debtOriginalAmount: 400,
          debtBalanceBefore: 400,
          debtBalanceAfter: 0,
          customerTotalBefore: 1000,
          customerTotalAfter: 600,
          currency: "KES",
          paidAt: "2026-12-15T11:00:00Z",
          paidDate: "2026-12-15",
          recordedByStaffUserId: "staff-1",
          recordedByName: "cashier1",
          debtCreatedAt: "2026-12-14T10:00:00Z",
          debtNotes: null,
          notes: null,
        },
      ],
    });

    renderPage({}, "/debts?tab=debts");

    const historyBtn = await screen.findByTitle(/view repayment history/i);
    fireEvent.click(historyBtn);

    await waitFor(() => {
      expect(screen.getByText(/repayment history — chris/i)).toBeInTheDocument();
      expect(screen.getByText(/original total/i)).toBeInTheDocument();
      expect(screen.getByText(/current balance/i)).toBeInTheDocument();
    });
    expect(debtsApi.fetchBranchDebtRepayments).toHaveBeenCalledWith(
      "test-token",
      "org-1",
      "branch-1",
      { customerName: "Chris" }
    );

    const singleDebtBtn = screen.getByRole("button", { name: /this debt only/i });
    fireEvent.click(singleDebtBtn);

    await waitFor(() => {
      expect(debtsApi.fetchDebtRepaymentHistory).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        "debt-1"
      );
    });
  });

  it("switches to Repayment tab immediately after Debts and shows daily repayment totals", async () => {
    vi.mocked(debtsApi.fetchBranchDebtRepayments).mockResolvedValue({
      branchId: "branch-1",
      customerName: null,
      customerPhone: null,
      debtId: null,
      totalOriginal: 0,
      totalRepaid: 500,
      currentOutstanding: 500,
      trackedRepaid: 500,
      untrackedLegacyRepaid: 0,
      dailyTotals: [
        {
          date: "2026-12-15",
          totalRepaid: 500,
          paymentCount: 1,
          customerTotalBeforeFirstPayment: null,
          customerTotalAfterLastPayment: null,
        },
      ],
      repayments: [
        {
          id: "rep-2",
          paymentBatchId: "batch-2",
          debtId: "debt-2",
          customerId: "cust-1",
          customerName: "Chris",
          customerPhone: null,
          settlementMode: "BULK_BY_NAME",
          paymentAmount: 500,
          debtOriginalAmount: 1000,
          debtBalanceBefore: 1000,
          debtBalanceAfter: 500,
          customerTotalBefore: 1000,
          customerTotalAfter: 500,
          currency: "KES",
          paidAt: "2026-12-15T12:00:00Z",
          paidDate: "2026-12-15",
          recordedByStaffUserId: "staff-1",
          recordedByName: "cashier1",
          debtCreatedAt: "2026-12-14T10:00:00Z",
          debtNotes: null,
          notes: null,
        },
      ],
    });

    renderPage({}, "/debts?tab=debts");

    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.trim())).toEqual([
      "Expenses",
      "Debts",
      "Repayment",
      "Utilities",
    ]);

    const repaymentTab = screen.getByRole("tab", { name: /^repayment$/i });
    fireEvent.click(repaymentTab);

    await waitFor(() => {
      expect(screen.getByText("Chris")).toBeInTheDocument();
    });
    expect(screen.queryByText(/daily repaid:/i)).not.toBeInTheDocument();
    const countBadge = screen.getByLabelText("1 items");
    expect(countBadge.parentElement).toHaveTextContent(/15\/12\/2026.*ksh\s*500/i);
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(headers).toEqual([
      "No.",
      "Customer",
      "Posted on",
      "Paid on",
      "Debt before",
      "Repaid",
      "Debt after",
      "Total before",
      "Total after",
      "Recorded by",
    ]);
    const rowCells = screen.getAllByRole("cell");
    expect(rowCells[0].textContent?.trim()).toBe("1");
    expect(rowCells[1].textContent?.trim()).toBe("Chris");
    expect(rowCells[2].textContent?.trim()).toBe("14/12/2026");
    expect(rowCells[3].textContent?.trim()).toBe("15/12/2026");
    expect(rowCells[4].querySelector("span")).toHaveClass("dark:text-slate-400");
    expect(rowCells[5].querySelector("span")).toHaveClass("dark:text-emerald-400");
    expect(rowCells[6].querySelector("span")).toHaveClass("dark:text-rose-400");
    expect(rowCells[7].querySelector("span")).toHaveClass("dark:text-slate-200");
    expect(rowCells[8].querySelector("span")).toHaveClass("dark:text-primary-400");
    expect(screen.getByText(/^total repaid$/i)).toBeInTheDocument();
  });

  it("paginates repayments with a default page size of 20", async () => {
    const repayments = Array.from({ length: 22 }, (_, i) => ({
      id: `rep-${i + 1}`,
      paymentBatchId: `batch-${i + 1}`,
      debtId: `debt-${i + 1}`,
      customerId: `cust-${i + 1}`,
      customerName: `Customer ${i + 1}`,
      customerPhone: null,
      settlementMode: "SINGLE" as const,
      paymentAmount: 100,
      debtOriginalAmount: 200,
      debtBalanceBefore: 200,
      debtBalanceAfter: 100,
      customerTotalBefore: 200,
      customerTotalAfter: 100,
      currency: "KES",
      paidAt: "2026-12-15T12:00:00Z",
      paidDate: "2026-12-15",
      recordedByStaffUserId: "staff-1",
      recordedByName: "cashier1",
      debtCreatedAt: "2026-12-14T10:00:00Z",
      debtNotes: null,
      notes: null,
    }));

    vi.mocked(debtsApi.fetchBranchDebtRepayments).mockResolvedValue({
      branchId: "branch-1",
      customerName: null,
      customerPhone: null,
      debtId: null,
      totalOriginal: 2400,
      totalRepaid: 1200,
      currentOutstanding: 1200,
      trackedRepaid: 1200,
      untrackedLegacyRepaid: 0,
      dailyTotals: [],
      repayments,
    });

    renderPage({}, "/debts?tab=repayment");

    await waitFor(() => {
      expect(screen.getByText("Customer 1")).toBeInTheDocument();
    });
    expect(screen.getByText("Customer 20")).toBeInTheDocument();
    expect(screen.queryByText("Customer 21")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Items per page")).toHaveValue("20 / pg");

    const nextPageBtn = screen.getByRole("button", { name: "Next page" });
    fireEvent.click(nextPageBtn);

    await waitFor(() => {
      expect(screen.getByText("Customer 21")).toBeInTheDocument();
      expect(screen.getByText("Customer 22")).toBeInTheDocument();
    });
    expect(screen.getAllByRole("cell")[0]).toHaveTextContent("21");
    expect(screen.queryByText("Customer 1")).not.toBeInTheDocument();
  });

  it("displays only the first name in the Issued by column", async () => {
    const debtWithFullName: debtsApi.CustomerDebtResponse = {
      id: "debt-issued-by",
      customerId: "cust-1",
      customerName: "Brayo",
      customerPhone: null,
      saleId: null,
      amount: 230,
      amountSettled: 0,
      outstanding: 230,
      currency: "KES",
      dueDate: null,
      status: "OPEN",
      notes: null,
      issuedBy: "Otongolo Brian",
      createdByStaffUserId: "staff-1",
      createdAt: "2026-10-28T10:00:00Z",
    };

    vi.mocked(debtsApi.fetchDebts).mockResolvedValue({
      content: [debtWithFullName],
      totalElements: 1,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true,
    });

    renderPage({}, "/debts?tab=debts");

    await waitFor(() => {
      expect(screen.getByText("Brayo")).toBeInTheDocument();
    });
    const issuedByCell = screen.getByTitle("Otongolo Brian");
    expect(issuedByCell).toHaveTextContent("Otongolo");
    expect(screen.queryByText("Otongolo Brian")).not.toBeInTheDocument();
  });

  it("excludes Issued by from the Search debts input", async () => {
    const debts: debtsApi.CustomerDebtResponse[] = [
      {
        id: "debt-a",
        customerId: "cust-1",
        customerName: "Anto",
        customerPhone: null,
        saleId: null,
        amount: 110,
        amountSettled: 0,
        outstanding: 110,
        currency: "KES",
        dueDate: null,
        status: "OPEN",
        notes: null,
        issuedBy: "Otongolo Brian",
        createdByStaffUserId: "staff-1",
        createdAt: "2026-06-03T10:00:00Z",
      },
      {
        id: "debt-b",
        customerId: "cust-2",
        customerName: "Chris",
        customerPhone: null,
        saleId: null,
        amount: 220,
        amountSettled: 0,
        outstanding: 220,
        currency: "KES",
        dueDate: null,
        status: "OPEN",
        notes: null,
        issuedBy: "Faith",
        createdByStaffUserId: "staff-2",
        createdAt: "2026-11-28T10:00:00Z",
      },
    ];

    vi.mocked(debtsApi.fetchDebts).mockResolvedValue({
      content: debts,
      totalElements: 2,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true,
    });

    renderPage({}, "/debts?tab=debts");

    await waitFor(() => {
      expect(screen.getByText("Anto")).toBeInTheDocument();
      expect(screen.getByText("Chris")).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText("Search debts…");
    fireEvent.change(searchInput, { target: { value: "Otongolo" } });

    await waitFor(() => {
      expect(screen.queryByText("Anto")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Chris")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "Anto" } });
    await waitFor(() => {
      expect(screen.getByText("Anto")).toBeInTheDocument();
    });
    expect(screen.queryByText("Chris")).not.toBeInTheDocument();
  });

  it("orders debts with the last saved (most recent createdAt) first by default", async () => {
    const debts: debtsApi.CustomerDebtResponse[] = [
      {
        id: "debt-old",
        customerId: "cust-1",
        customerName: "Anto",
        customerPhone: null,
        saleId: null,
        amount: 110,
        amountSettled: 0,
        outstanding: 110,
        currency: "KES",
        dueDate: null,
        status: "OPEN",
        notes: null,
        issuedBy: "Faith",
        createdByStaffUserId: "staff-1",
        createdAt: "2026-06-03T10:00:00Z",
      },
      {
        id: "debt-newest",
        customerId: "cust-2",
        customerName: "Sam",
        customerPhone: null,
        saleId: null,
        amount: 250,
        amountSettled: 0,
        outstanding: 250,
        currency: "KES",
        dueDate: null,
        status: "OPEN",
        notes: null,
        issuedBy: "Brian",
        createdByStaffUserId: "staff-2",
        createdAt: "2026-12-15T12:00:00Z",
      },
      {
        id: "debt-mid",
        customerId: "cust-3",
        customerName: "Chris",
        customerPhone: null,
        saleId: null,
        amount: 220,
        amountSettled: 0,
        outstanding: 220,
        currency: "KES",
        dueDate: null,
        status: "OPEN",
        notes: null,
        issuedBy: "Brayo",
        createdByStaffUserId: "staff-3",
        createdAt: "2026-11-28T10:00:00Z",
      },
    ];

    vi.mocked(debtsApi.fetchDebts).mockResolvedValue({
      content: debts,
      totalElements: 3,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true,
    });

    renderPage({}, "/debts?tab=debts");

    await waitFor(() => {
      expect(screen.getByText("Sam")).toBeInTheDocument();
    });

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("Sam");
    expect(rows[1]).toHaveTextContent("Chris");
    expect(rows[2]).toHaveTextContent("Anto");
  });

  it("formats expense and debt capture amounts with commas and caps at 6 integer digits", async () => {
    renderPage({}, "/debts?tab=expenses");

    const recordExpenseBtn = await screen.findByRole("button", { name: /^record$/i });
    fireEvent.click(recordExpenseBtn);

    const expAmountInput = document.getElementById("expAmount") as HTMLInputElement;
    expect(expAmountInput).toBeInTheDocument();
    fireEvent.change(expAmountInput, { target: { value: "6666666" } });
    expect(expAmountInput).toHaveValue("666,666");

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    const debtsTab = screen.getByRole("tab", { name: /^debts$/i });
    fireEvent.click(debtsTab);

    const recordDebtBtn = await screen.findByRole("button", { name: /record debt/i });
    fireEvent.click(recordDebtBtn);

    const debtAmountInput = document.getElementById("debtAmount") as HTMLInputElement;
    expect(debtAmountInput).toBeInTheDocument();
    fireEvent.change(debtAmountInput, { target: { value: "5555555" } });
    expect(debtAmountInput).toHaveValue("555,555");
  });

  it("applies debt-repayments table customization settings (column visibility, labels, row numbers)", async () => {
    vi.mocked(debtsApi.fetchBranchDebtRepayments).mockResolvedValue({
      branchId: "branch-1",
      customerName: null,
      customerPhone: null,
      debtId: null,
      totalOriginal: 1000,
      totalRepaid: 500,
      currentOutstanding: 500,
      trackedRepaid: 500,
      untrackedLegacyRepaid: 0,
      dailyTotals: [],
      repayments: [
        {
          id: "rep-custom-1",
          paymentBatchId: "batch-1",
          debtId: "debt-1",
          customerId: "cust-1",
          customerName: "Chris",
          customerPhone: null,
          settlementMode: "SINGLE",
          paymentAmount: 500,
          debtOriginalAmount: 1000,
          debtBalanceBefore: 1000,
          debtBalanceAfter: 500,
          customerTotalBefore: 1000,
          customerTotalAfter: 500,
          currency: "KES",
          paidAt: "2026-12-15T12:00:00Z",
          paidDate: "2026-12-15",
          recordedByStaffUserId: "staff-1",
          recordedByName: "billy",
          debtCreatedAt: "2026-12-14T10:00:00Z",
          debtNotes: null,
          notes: null,
        },
      ],
    });

    const customColumns = TABLE_REGISTRY["debt-repayments"].columns.map((c) => ({
      key: c.key,
      label: c.key === "repaid" ? "Amount paid" : c.defaultLabel,
      defaultLabel: c.defaultLabel,
      customLabel: c.key === "repaid" ? "Amount paid" : undefined,
      visible: c.key !== "debtDate",
      defaultVisible: c.defaultVisible !== false,
      canHide: c.canHide !== false,
      order: c.defaultOrder,
      defaultOrder: c.defaultOrder,
      align: c.defaultAlign ?? ("left" as const),
      sortable: c.sortable !== false,
    }));

    const mockTableCtx: TableCustomizationContextValue = {
      isSaving: false,
      getTableConfig: (id) => (id === "debt-repayments" ? customColumns : []),
      getVisibleColumns: (id) =>
        id === "debt-repayments" ? customColumns.filter((c) => c.visible) : [],
      isColumnVisible: (id, key) =>
        id === "debt-repayments"
          ? customColumns.find((c) => c.key === key)?.visible ?? true
          : true,
      getColumnLabel: (id, key, fallback) =>
        id === "debt-repayments"
          ? customColumns.find((c) => c.key === key)?.label ?? fallback ?? key
          : fallback ?? key,
      getColumnAlign: () => "left",
      getTableDensity: () => "compact",
      getTablePageSize: () => 10,
      getShowRowNumbers: (id) => id !== "debt-repayments",
      getZebraStriping: () => true,
      setColumnVisibility: vi.fn(),
      setColumnLabel: vi.fn(),
      setColumnAlign: vi.fn(),
      moveColumnOrder: vi.fn(),
      setColumnOrder: vi.fn(),
      setTableDensity: vi.fn(),
      setTablePageSize: vi.fn(),
      setShowRowNumbers: vi.fn(),
      setZebraStriping: vi.fn(),
      resetTableToDefaults: vi.fn(),
      resetAllTablesToDefaults: vi.fn(),
    };

    const store = configureStore({
      reducer: {
        auth: authReducer,
        orgContext: orgContextReducer,
        cart: cartReducer,
      },
      preloadedState: {
        auth: {
          token: "test-token",
          iamUserId: "user-1",
          username: "testuser",
          expiresAt: null,
          refreshToken: null,
          roles: ["OPERATOR"],
        },
        orgContext: {
          orgId: "org-1",
          orgName: "Acme",
          branchId: "branch-1",
          branchName: "Main Branch",
          terminalId: "term-1",
          terminalCode: null,
          terminalName: "T1",
        },
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <Provider store={store}>
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={["/debts?tab=repayment"]}>
            <ToastProvider>
              <TableCustomizationContext.Provider value={mockTableCtx}>
                <DebtsAndExpensesPage />
              </TableCustomizationContext.Provider>
            </ToastProvider>
          </MemoryRouter>
        </QueryClientProvider>
      </Provider>
    );

    await waitFor(() => {
      expect(screen.getByText("Chris")).toBeInTheDocument();
    });

    const headers = screen.getAllByRole("columnheader").map((th) =>
      th.textContent?.replace(/[↑↓\s]+$/g, "").trim()
    );
    expect(headers).not.toContain("No.");
    expect(headers).not.toContain("Posted on");
    expect(headers).toContain("Amount paid");
    expect(headers).not.toContain("Repaid");
  });

  it("supports multi-capture expense entry with add/remove rows, live total, and single batch submit", async () => {
    vi.mocked(miscExpensesApi.createMiscExpensesBatch).mockResolvedValue([
      {
        id: "exp-1",
        amount: 250,
        category: "Bills",
        description: "Water bill",
        incurredBy: "Cashier",
        receiptRef: null,
        terminalId: null,
        shiftId: null,
        createdByStaffUserId: "user-1",
        createdAt: "2026-12-16T12:00:00Z",
      },
      {
        id: "exp-2",
        amount: 750,
        category: "Supplies",
        description: "Cleaning soap",
        incurredBy: "Cashier",
        receiptRef: null,
        terminalId: null,
        shiftId: null,
        createdByStaffUserId: "user-1",
        createdAt: "2026-12-16T12:00:00Z",
      },
    ]);

    renderPage({}, "/debts?tab=expenses");

    const recordBtn = await screen.findByRole("button", { name: /^record$/i });
    fireEvent.click(recordBtn);

    const saveBtn = screen.getByRole("button", { name: /^save$/i });
    expect(saveBtn).toBeDisabled();
    expect(screen.getByText("Total 0")).toBeInTheDocument();

    // Fill first expense
    const amount1 = document.getElementById("expAmount") as HTMLInputElement;
    const desc1 = document.getElementById("expDescription") as HTMLInputElement;
    fireEvent.change(amount1, { target: { value: "250" } });
    fireEvent.change(desc1, { target: { value: "Water bill" } });
    expect(saveBtn).toBeEnabled();
    expect(screen.getByText("Total 250")).toBeInTheDocument();

    // Add second expense row
    fireEvent.click(screen.getByRole("button", { name: /add expense/i }));
    expect(screen.getByText("Expense #1")).toBeInTheDocument();
    expect(screen.getByText("Expense #2")).toBeInTheDocument();

    // Save disabled until second row amount is provided
    expect(saveBtn).toBeDisabled();

    // Second row inherits category & incurredBy from first row
    const cat2 = document.getElementById("expCategory-1") as HTMLInputElement;
    const incurred2 = document.getElementById("expIncurredBy-1") as HTMLInputElement;
    expect(cat2.value).toBe("Bills");
    expect(incurred2.value).toBe("Cashier");

    const amount2 = document.getElementById("expAmount-1") as HTMLInputElement;
    const desc2 = document.getElementById("expDescription-1") as HTMLInputElement;
    fireEvent.focus(cat2);
    fireEvent.change(cat2, { target: { value: "Supplies" } });
    fireEvent.keyDown(cat2, { key: "Enter" });
    fireEvent.change(amount2, { target: { value: "750" } });
    fireEvent.change(desc2, { target: { value: "Cleaning soap" } });

    expect(saveBtn).toBeEnabled();
    expect(screen.getByText("Total 1,000")).toBeInTheDocument();

    // Add and remove a third row to verify remove works and updates total
    fireEvent.click(screen.getByRole("button", { name: /add expense/i }));
    expect(screen.getByText("Expense #3")).toBeInTheDocument();
    const amount3 = document.getElementById("expAmount-2") as HTMLInputElement;
    fireEvent.change(amount3, { target: { value: "100" } });
    expect(screen.getByText("Total 1,100")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove expense 3" }));
    expect(screen.queryByText("Expense #3")).not.toBeInTheDocument();
    expect(screen.getByText("Total 1,000")).toBeInTheDocument();

    // Submit all rows in one call
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(miscExpensesApi.createMiscExpensesBatch).toHaveBeenCalledTimes(1);
    });
    expect(miscExpensesApi.createMiscExpensesBatch).toHaveBeenCalledWith(
      "test-token",
      "org-1",
      "branch-1",
      [
        expect.objectContaining({
          amount: 250,
          category: "Bills",
          description: "Water bill",
          incurredBy: "Cashier",
        }),
        expect.objectContaining({
          amount: 750,
          category: "Supplies",
          description: "Cleaning soap",
          incurredBy: "Cashier",
        }),
      ]
    );
  });

  it("shows error banner when batch expense submission fails", async () => {
    vi.mocked(miscExpensesApi.createMiscExpensesBatch).mockRejectedValueOnce(
      Object.assign(new Error("Date recorded cannot be in the future."), {
        data: { message: "Date recorded cannot be in the future.", requestId: "req-exp-1" },
      })
    );

    renderPage({}, "/debts?tab=expenses");

    const recordBtn = await screen.findByRole("button", { name: /^record$/i });
    fireEvent.click(recordBtn);

    fireEvent.change(document.getElementById("expAmount") as HTMLInputElement, {
      target: { value: "500" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Date recorded cannot be in the future."
      );
    });
  });

  it("orders expenses with the last added (most recent createdAt) first and refreshes table after batch save", async () => {
    const olderExpense: miscExpensesApi.MiscExpenseResponse = {
      id: "exp-old",
      amount: 100,
      category: "Bills",
      description: "Older lunch",
      incurredBy: "Alpha",
      receiptRef: null,
      terminalId: null,
      shiftId: null,
      createdByStaffUserId: "user-1",
      createdAt: "2026-12-10T10:00:00Z",
    };
    const newerExpense1: miscExpensesApi.MiscExpenseResponse = {
      id: "exp-new-1",
      amount: 250,
      category: "Supplies",
      description: "First in batch",
      incurredBy: "Zebra",
      receiptRef: null,
      terminalId: null,
      shiftId: null,
      createdByStaffUserId: "user-1",
      createdAt: "2026-12-16T12:00:00.000Z",
    };
    const newerExpense2: miscExpensesApi.MiscExpenseResponse = {
      id: "exp-new-2",
      amount: 400,
      category: "Transport",
      description: "Last in batch",
      incurredBy: "Middle",
      receiptRef: null,
      terminalId: null,
      shiftId: null,
      createdByStaffUserId: "user-1",
      createdAt: "2026-12-16T12:00:00.001Z",
    };

    vi.mocked(miscExpensesApi.fetchMiscExpenses)
      .mockResolvedValue({
        content: [olderExpense],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 10,
        totalAmount: 100,
      });

    vi.mocked(miscExpensesApi.createMiscExpensesBatch).mockImplementationOnce(async () => {
      vi.mocked(miscExpensesApi.fetchMiscExpenses).mockResolvedValue({
        content: [olderExpense, newerExpense1, newerExpense2],
        totalElements: 3,
        totalPages: 1,
        number: 0,
        size: 10,
        totalAmount: 750,
      });
      return [newerExpense1, newerExpense2];
    });

    renderPage({}, "/debts?tab=expenses");

    await waitFor(() => {
      expect(screen.getByText("Older lunch")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^record$/i }));
    fireEvent.change(document.getElementById("expAmount") as HTMLInputElement, {
      target: { value: "250" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(screen.getByText("Last in batch")).toBeInTheDocument();
    });

    const rows = screen.getAllByRole("row").slice(1); // skip header
    expect(rows[0]).toHaveTextContent("Last in batch");
    expect(rows[1]).toHaveTextContent("First in batch");
    expect(rows[2]).toHaveTextContent("Older lunch");

    const headers = screen.getAllByRole("columnheader").map((th) =>
      th.textContent?.replace(/[↑↓\s]+$/g, "").trim()
    );
    expect(headers).toEqual([
      "No.",
      "Spent on",
      "Amount",
      "Posted on",
      "Spent by",
      "Description",
      "Actions",
    ]);
  });

  it("uses Spent on, Spent by, and Posted on labels in Group by selector and grouped table header", async () => {
    vi.mocked(miscExpensesApi.fetchGroupedExpenses).mockResolvedValue([
      {
        groupKey: "Bills",
        groupLabel: "Bills",
        count: 2,
        totalAmount: 500,
      },
    ]);

    renderPage({}, "/debts?tab=expenses");

    await waitFor(() => {
      expect(document.getElementById("exp-group-by")).toBeInTheDocument();
    });

    const groupByInput = document.getElementById("exp-group-by") as HTMLInputElement;
    fireEvent.focus(groupByInput);

    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByText("Spent on")).toBeInTheDocument();
    expect(within(listbox).getByText("Spent by")).toBeInTheDocument();
    expect(within(listbox).getByText("Posted on")).toBeInTheDocument();

    fireEvent.click(within(listbox).getByText("Spent on"));
    await waitFor(() => {
      expect(miscExpensesApi.fetchGroupedExpenses).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        expect.objectContaining({ groupBy: "category" })
      );
    });

    await waitFor(() => {
      expect(screen.getByText("Bills")).toBeInTheDocument();
    });
    const groupedHeaders = screen.getAllByRole("columnheader").map((th) => th.textContent?.trim());
    expect(groupedHeaders).toEqual(["No.", "Spent on", "Amount"]);

    const clearGroupBtn = screen.getByRole("button", { name: "Clear group" });
    fireEvent.click(clearGroupBtn);
    expect(screen.queryByRole("button", { name: "Clear group" })).not.toBeInTheDocument();
    expect(
      (document.getElementById("exp-group-by") as HTMLInputElement).value
    ).toBe("None");
  });
});

