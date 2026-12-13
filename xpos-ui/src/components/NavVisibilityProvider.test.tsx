import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "@/store/slices/authSlice";
import orgContextReducer from "@/store/slices/orgContextSlice";
import cartReducer from "@/store/slices/cartSlice";
import { NavVisibilityProvider } from "./NavVisibilityProvider";
import { AdminLayout } from "./AdminLayout";
import { setStoredNavVisibility } from "@/utils/navVisibilityStorage";
import * as navVisibilityApi from "@/api/navVisibility";
import * as orgsApi from "@/api/orgs";

vi.mock("@/api/navVisibility");
vi.mock("@/api/orgs");
vi.mock("@/components/AssistantWidget", () => ({
  AssistantWidget: () => null,
}));

function renderAdminWithVisibility(orgId: string | null = "org-1") {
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
        orgId,
        orgName: orgId ? "Test Org" : null,
        branchId: null,
        branchName: null,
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
        <MemoryRouter initialEntries={["/admin"]}>
          <NavVisibilityProvider>
            <AdminLayout />
          </NavVisibilityProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </Provider>
  );
}

describe("NavVisibilityProvider + AdminLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(orgsApi.fetchOrgs).mockResolvedValue({
      content: [{ id: "org-1", name: "Test Org", status: "ACTIVE" } as never],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 200,
      first: true,
      last: true,
    });
  });

  it("renders loading skeleton and does not flash hidden menu items while settings are loading", async () => {
    let resolveFetch!: (value: navVisibilityApi.NavVisibilityResponse) => void;
    vi.mocked(navVisibilityApi.fetchNavVisibility).mockReturnValue(
      new Promise((resolve) => {
        resolveFetch = resolve;
      })
    );

    renderAdminWithVisibility("org-1");

    // While pending, hidden items like Branches or Stock taking schedules must NOT be shown
    expect(screen.queryByText("Branches")).not.toBeInTheDocument();
    expect(screen.queryByText("Stock taking schedules")).not.toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Admin" })).toHaveAttribute("aria-busy", "true");

    resolveFetch({
      admin: {
        "/admin/branches": false,
        "/admin/stock-taking-schedules": false,
      },
      operator: {},
      header: {},
      adminLabels: {},
      operatorLabels: {},
      headerLabels: {},
    });

    await waitFor(() => {
      expect(screen.getByText("Dashboard")).toBeInTheDocument();
    });
    expect(screen.queryByText("Branches")).not.toBeInTheDocument();
    expect(screen.queryByText("Stock taking schedules")).not.toBeInTheDocument();
  });

  it("hydrates immediately from localStorage cache without flashing hidden items", () => {
    setStoredNavVisibility("org-1", {
      admin: {
        "/admin/branches": false,
        "/admin/stock-taking-schedules": false,
      },
      operator: {},
      header: {},
      adminLabels: {},
      operatorLabels: {},
      headerLabels: {},
    });

    vi.mocked(navVisibilityApi.fetchNavVisibility).mockReturnValue(new Promise(() => {}));

    renderAdminWithVisibility("org-1");

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Branches")).not.toBeInTheDocument();
    expect(screen.queryByText("Stock taking schedules")).not.toBeInTheDocument();
  });
});
