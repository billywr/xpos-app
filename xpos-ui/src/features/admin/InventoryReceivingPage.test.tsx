import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "@/store/slices/authSlice";
import orgContextReducer from "@/store/slices/orgContextSlice";
import cartReducer from "@/store/slices/cartSlice";
import { InventoryReceivingPage } from "./InventoryReceivingPage";
import { ADMIN_NAV_ITEMS, ADMIN_GROUP_ORDER } from "@/config/adminNavItems";
import * as orgsApi from "@/api/orgs";
import * as branchesApi from "@/api/branches";

vi.mock("@/api/orgs");
vi.mock("@/api/branches");
vi.mock("@/features/admin/SuppliersListPage", () => ({
  SuppliersListPage: ({ initialOrgId }: { initialOrgId?: string }) => (
    <div data-testid="suppliers-tab-content">Suppliers ({initialOrgId})</div>
  ),
}));
vi.mock("@/features/admin/GoodsReceiptPage", () => ({
  GoodsReceiptPage: ({
    initialOrgId,
    initialBranchId,
  }: {
    initialOrgId?: string;
    initialBranchId?: string;
  }) => (
    <div data-testid="add-stock-tab-content">
      Add stock ({initialOrgId}/{initialBranchId})
    </div>
  ),
}));
vi.mock("@/features/admin/StandardStockCountAdminPage", () => ({
  StandardStockCountAdminPage: ({
    initialOrgId,
    initialBranchId,
    embedded,
  }: {
    initialOrgId?: string;
    initialBranchId?: string;
    embedded?: boolean;
  }) => (
    <div data-testid="stock-taking-tab-content" data-embedded={String(Boolean(embedded))}>
      Stock taking ({initialOrgId}/{initialBranchId})
    </div>
  ),
}));
vi.mock("@/features/admin/InventoryPage", () => ({
  InventoryPage: ({
    initialOrgId,
    initialBranchId,
  }: {
    initialOrgId?: string;
    initialBranchId?: string;
  }) => (
    <div data-testid="inventory-tab-content">
      Inventory ({initialOrgId}/{initialBranchId})
    </div>
  ),
}));

function renderPage(initialEntry = "/admin/inventory") {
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
        username: "admin",
        expiresAt: null,
        refreshToken: null,
        roles: ["ROLE_ADMIN"],
      },
      orgContext: {
        orgId: "org-1",
        orgName: "Test Org",
        branchId: "branch-1",
        branchName: "Main Branch",
        terminalId: null,
        terminalName: null,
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
        <MemoryRouter initialEntries={[initialEntry]}>
          <InventoryReceivingPage />
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

describe("InventoryReceivingPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    vi.mocked(orgsApi.fetchOrgs).mockResolvedValue({
      content: [{ id: "org-1", name: "Test Org", status: "ACTIVE" } as never],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 200,
      first: true,
      last: true,
    });
    vi.mocked(branchesApi.fetchBranches).mockResolvedValue({
      content: [{ id: "branch-1", name: "Main Branch", deletedAt: null } as never],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 200,
      first: true,
      last: true,
    });
  });

  it("renders Suppliers, Add stock, Take stock, and Inventory tabs in order", async () => {
    renderPage();

    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((t) => t.textContent?.trim())).toEqual([
      "Suppliers",
      "Add stock",
      "Take stock",
      "Inventory",
    ]);

    expect(screen.getByTestId("add-stock-tab-content")).toBeInTheDocument();
  });

  it("switches to embedded Take stock tab when clicked or opened via ?tab=stock-taking", async () => {
    renderPage();

    const takeStockTab = await screen.findByRole("tab", { name: "Take stock" });
    await waitFor(() => {
      expect(takeStockTab).not.toBeDisabled();
    });
    fireEvent.click(takeStockTab);

    const panel = await screen.findByTestId("stock-taking-tab-content");
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute("data-embedded", "true");
    expect(panel).toHaveTextContent("Stock taking (org-1/branch-1)");
  });

  it("normalizes ?tab=standard-stock-count to the Take stock tab", async () => {
    renderPage("/admin/inventory?tab=standard-stock-count");

    const panel = await screen.findByTestId("stock-taking-tab-content");
    expect(panel).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Take stock" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
  });
});

describe("Admin sidebar Stock & inventory configuration", () => {
  it("removes the Inventory folder and keeps Stock & inventory as a single-item top-level group", () => {
    expect(ADMIN_GROUP_ORDER).not.toContain("Inventory");
    expect(ADMIN_GROUP_ORDER).toContain("Stock & inventory");

    const standardStockNav = ADMIN_NAV_ITEMS.find(
      (i) => i.to === "/admin/standard-stock-count"
    );
    expect(standardStockNav).toBeUndefined();

    const stockAndInvItems = ADMIN_NAV_ITEMS.filter(
      (i) => i.group === "Stock & inventory"
    );
    expect(stockAndInvItems).toHaveLength(1);
    expect(stockAndInvItems[0].to).toBe("/admin/inventory");
    expect(stockAndInvItems[0].label).toBe("Stock & inventory");
  });
});
