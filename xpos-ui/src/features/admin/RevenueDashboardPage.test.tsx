import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "@/store/slices/authSlice";
import orgContextReducer from "@/store/slices/orgContextSlice";
import cartReducer from "@/store/slices/cartSlice";
import { ToastProvider } from "@/contexts/ToastContext";
import { RevenueDashboardPage } from "./RevenueDashboardPage";
import * as orgsApi from "@/api/orgs";
import * as branchesApi from "@/api/branches";
import * as revenueApi from "@/api/revenueDashboard";
import * as miscExpensesApi from "@/api/miscExpenses";
import * as recurringUtilitiesApi from "@/api/recurringUtilities";
import {
  formatDateInput,
  getDateForDayOffset,
  getDayOffsetLabel,
} from "@/utils/formatDate";

vi.mock("@/api/orgs");
vi.mock("@/api/branches");
vi.mock("@/api/revenueDashboard");
vi.mock("@/api/miscExpenses");
vi.mock("@/api/recurringUtilities");

function wrap(component: React.ReactElement) {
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
        username: null,
        expiresAt: null,
        refreshToken: null,
        roles: [],
      },
    },
  });
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>{component}</ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe("RevenueDashboardPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(orgsApi.fetchOrgs).mockResolvedValue({
      content: [
        {
          id: "org-1",
          name: "Acme",
          status: "ACTIVE",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
      ],
      totalElements: 1,
      totalPages: 1,
      size: 200,
      number: 0,
      first: true,
      last: true,
    });
    vi.mocked(branchesApi.fetchBranches).mockResolvedValue({
      content: [
        {
          id: "branch-1",
          name: "Main Branch",
          orgId: "org-1",
          businessId: "biz-1",
          status: "ACTIVE",
          timezone: "Africa/Nairobi",
          currency: "KES",
          createdAt: "2024-01-01T00:00:00Z",
          updatedAt: "2024-01-01T00:00:00Z",
        },
      ],
      totalElements: 1,
      totalPages: 1,
      size: 200,
      number: 0,
      first: true,
      last: true,
    });
    vi.mocked(revenueApi.fetchRevenueDashboard).mockResolvedValue({
      summary: {
        orgId: "org-1",
        branchId: "branch-1",
        startDate: "2025-01-01",
        endDate: "2025-01-31",
        revenueTotal: 150000,
        taxTotal: 22500,
        discountTotal: 5000,
        cogsTotal: 60000,
        expenseTotal: 10000,
        netProfit: 80000,
        saleCount: 42,
      },
      trend: [
        {
          date: "2025-01-15",
          revenue: 50000,
          tax: 7500,
          cogs: 20000,
          expenses: 3000,
          netProfit: 27000,
          saleCount: 15,
        },
        {
          date: "2025-01-16",
          revenue: 52000,
          tax: 7800,
          cogs: 21000,
          expenses: 7000,
          netProfit: 24000,
          saleCount: 16,
        },
      ],
    });
    vi.mocked(miscExpensesApi.fetchMiscExpenses).mockResolvedValue({
      content: [
        {
          id: "exp-1",
          amount: 3000,
          category: "Transport",
          description: "Fuel",
          incurredBy: null,
          receiptRef: null,
          terminalId: null,
          shiftId: null,
          createdByStaffUserId: "user-1",
          createdAt: "2025-01-15T10:00:00Z",
        },
        {
          id: "exp-2",
          amount: 500,
          category: "Police",
          description: "P",
          incurredBy: null,
          receiptRef: null,
          terminalId: null,
          shiftId: null,
          createdByStaffUserId: "user-1",
          createdAt: "2025-01-15T11:00:00Z",
        },
      ],
      totalElements: 2,
      totalPages: 1,
      size: 500,
      number: 0,
      totalAmount: 3500,
    });
    vi.mocked(recurringUtilitiesApi.fetchRecurringUtilities).mockResolvedValue({
      items: [
        {
          id: "util-1",
          orgId: "org-1",
          branchId: "branch-1",
          name: "Electricity",
          amount: 5000,
          effectiveFrom: "2025-01-01",
          effectiveTo: null,
          applyTiming: "BEGINNING_OF_MONTH",
          dueDayOfMonth: 5,
          payee: "Power Co",
          accountNumber: "ELEC-123",
          incurredBy: null,
          notes: "Monthly token",
          active: true,
          createdByStaffUserId: "user-1",
          createdByStaffUserName: "Admin",
          createdAt: "2025-01-01T00:00:00Z",
          updatedAt: "2025-01-01T00:00:00Z",
        },
      ],
      page: 0,
      size: 200,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it("shows Revenue & P&L title and load prompt", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Revenue & P&L/)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /refresh dashboard/i })).toBeInTheDocument();
  });

  it("displays Expenses and Net Profit when dashboard is loaded", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /refresh dashboard/i })).toBeInTheDocument();
    });

    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(screen.getByRole("button", { name: /refresh dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText(/Tot exp:/i)).toBeInTheDocument();
      expect(screen.getByText(/Expense :/i)).toBeInTheDocument();
      expect(screen.getByText("Net profit")).toBeInTheDocument();
    });
  });

  it("automatically adjusts dates when end date is set before start date", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Revenue & P&L/)).toBeInTheDocument();
    });

    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(screen.getByText("Custom"));

    const inputs = screen.getAllByDisplayValue(/20\d\d-\d\d-\d\d/);
    expect(inputs.length).toBeGreaterThanOrEqual(2);
    const [startInput, endInput] = inputs;

    // Set start date to a future date
    fireEvent.change(startInput, { target: { value: "2026-05-20" } });
    fireEvent.change(endInput, { target: { value: "2026-05-10" } });

    // End date was before start date; start date should auto-adjust to match end date
    expect(startInput).toHaveValue("2026-05-10");
    expect(endInput).toHaveValue("2026-05-10");
    expect(screen.getByText(/Date Adjusted/i)).toBeInTheDocument();
  });

  it("keeps filter controls and reports page accessible when API returns an error", async () => {
    vi.mocked(revenueApi.fetchRevenueDashboard).mockRejectedValue(
      new Error("endDate must not be before startDate")
    );

    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Revenue & P&L/)).toBeInTheDocument();
    });

    // Both the header and refresh button remain present
    expect(screen.getByRole("button", { name: /refresh dashboard/i })).toBeInTheDocument();
  });

  it("displays Profit (before expenses) tile alongside Net profit", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /refresh dashboard/i })).toBeInTheDocument();
    });

    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(screen.getByRole("button", { name: /refresh dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText("Profit")).toBeInTheDocument();
      expect(screen.getByText("Before expenses")).toBeInTheDocument();
      expect(screen.getByText("Net profit")).toBeInTheDocument();
      expect(screen.getByText("Profit - Expenses")).toBeInTheDocument();
    });
  });

  it("opens expense breakdown modal when clicking Expenses card", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /refresh dashboard/i })).toBeInTheDocument();
    });

    const { fireEvent } = await import("@testing-library/react");
    fireEvent.click(screen.getByRole("button", { name: /refresh dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText(/Tot exp:/i)).toBeInTheDocument();
    });

    // Click Expenses tile to open modal
    const expensesTile = screen.getByTitle(/Click to see breakdown of expenses/i);
    fireEvent.click(expensesTile);

    await waitFor(() => {
      expect(screen.getByText("Expenses & utilities")).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/Search expenses and utilities/i)).toBeInTheDocument();
      expect(screen.getByText("Period")).toBeInTheDocument();
      expect(screen.getByText("Exp")).toBeInTheDocument();
      expect(screen.getByText("Util")).toBeInTheDocument();
      expect(screen.getByText("tot")).toBeInTheDocument();
      expect(screen.getByText("Electricity")).toBeInTheDocument();
      expect(screen.getByText("Police")).toBeInTheDocument();
      expect(screen.getByText("Daily Bills")).toBeInTheDocument();
      expect(screen.getByText("(U)")).toBeInTheDocument();
      expect(screen.getAllByText("(E)").length).toBeGreaterThanOrEqual(1);
    });
  });

  it("changes range when quick preset button is clicked", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Today")).toBeInTheDocument();
      expect(screen.getByText("This Week")).toBeInTheDocument();
      expect(screen.getByText("Last Week")).toBeInTheDocument();
      expect(screen.getByText("7 Days")).toBeInTheDocument();
      expect(screen.getByText("This Month")).toBeInTheDocument();
      expect(screen.getByText("Last Month")).toBeInTheDocument();
      expect(screen.getByText("30 Days")).toBeInTheDocument();
      expect(screen.getByText("This Year")).toBeInTheDocument();
      expect(screen.getByText("Last Year")).toBeInTheDocument();
      expect(screen.getByText("Custom")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("This Week"));

    // Quick range triggers load dashboard immediately when org and branch are selected
    await waitFor(() => {
      expect(revenueApi.fetchRevenueDashboard).toHaveBeenCalled();
      expect(miscExpensesApi.fetchMiscExpenses).toHaveBeenCalled();
    });
  });

  it("steps backwards and forwards one day at a time up to Today with a fixed-width button", async () => {
    const todayStr = formatDateInput(getDateForDayOffset(0));
    const yesterdayStr = formatDateInput(getDateForDayOffset(1));
    const twoDaysAgoStr = formatDateInput(getDateForDayOffset(2));
    const twoDaysAgoLabel = getDayOffsetLabel(2);

    wrap(<RevenueDashboardPage />);

    const prevBtn = await screen.findByRole("button", { name: "Previous day" });
    const nextBtn = screen.getByRole("button", { name: "Next day" });
    const centerBtn = screen.getByRole("button", { name: "Today" });
    const stepperContainer = centerBtn.parentElement;

    expect(stepperContainer).toHaveClass("w-[132px]", "shrink-0");
    expect(nextBtn).toBeDisabled();

    await waitFor(() => {
      expect(revenueApi.fetchRevenueDashboard).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        todayStr,
        todayStr
      );
    });

    // Step back 1 day -> Yesterday
    fireEvent.click(prevBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Yesterday" })).toBeInTheDocument();
      expect(nextBtn).not.toBeDisabled();
      expect(revenueApi.fetchRevenueDashboard).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        yesterdayStr,
        yesterdayStr
      );
      expect(miscExpensesApi.fetchMiscExpenses).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        expect.objectContaining({ fromDate: yesterdayStr, toDate: yesterdayStr })
      );
      expect(recurringUtilitiesApi.fetchRecurringUtilities).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        expect.objectContaining({ startDate: yesterdayStr, endDate: yesterdayStr })
      );
    });
    expect(stepperContainer).toHaveClass("w-[132px]", "shrink-0");

    // Step back another day -> 2 days ago
    fireEvent.click(prevBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: twoDaysAgoLabel })).toBeInTheDocument();
      expect(revenueApi.fetchRevenueDashboard).toHaveBeenCalledWith(
        "test-token",
        "org-1",
        "branch-1",
        twoDaysAgoStr,
        twoDaysAgoStr
      );
    });
    expect(stepperContainer).toHaveClass("w-[132px]", "shrink-0");

    // Step forward 1 day -> Yesterday
    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Yesterday" })).toBeInTheDocument();
      expect(nextBtn).not.toBeDisabled();
    });

    // Step forward 1 day -> Today (Next day becomes disabled again)
    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();
      expect(nextBtn).toBeDisabled();
    });

    // Step back and click center label to jump straight back to Today
    fireEvent.click(prevBtn);
    fireEvent.click(prevBtn);
    const twoDaysBtn = await screen.findByRole("button", { name: twoDaysAgoLabel });
    fireEvent.click(twoDaysBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();
      expect(nextBtn).toBeDisabled();
    });

    // Switching to another preset resets day offset back to Today
    fireEvent.click(prevBtn);
    await screen.findByRole("button", { name: "Yesterday" });
    fireEvent.click(screen.getByRole("button", { name: "This Week" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Today" })).toBeInTheDocument();
      expect(nextBtn).toBeDisabled();
    });
  });

  it("uses active theme primary styling on positive KPI badges and accents", async () => {
    wrap(<RevenueDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText("Profit")).toBeInTheDocument();
      expect(screen.getByText("Net profit")).toBeInTheDocument();
    });

    const profitCard = screen.getByText("Profit").closest("div.rounded-xl");
    expect(profitCard).not.toBeNull();
    const profitMarginPill = profitCard!.querySelector("span.rounded-full");
    expect(profitMarginPill).not.toBeNull();
    expect(profitMarginPill!.className).toContain("bg-primary-50");
    expect(profitMarginPill!.className).toContain("dark:bg-primary-950/40");
    expect(profitMarginPill!.className).not.toContain("bg-teal");

    const netProfitCard = screen.getByText("Net profit").closest("div.rounded-xl");
    expect(netProfitCard).not.toBeNull();
    const netMarginPill = netProfitCard!.querySelector("span.rounded-full");
    expect(netMarginPill).not.toBeNull();
    expect(netMarginPill!.className).toContain("bg-primary-50");
    expect(netMarginPill!.className).toContain("dark:bg-primary-950/40");
    expect(netMarginPill!.className).not.toContain("bg-emerald");
  });
});
