import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { Provider } from "react-redux";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { configureStore } from "@reduxjs/toolkit";
import { MemoryRouter } from "react-router-dom";
import authReducer from "@/store/slices/authSlice";
import orgContextReducer from "@/store/slices/orgContextSlice";
import cartReducer from "@/store/slices/cartSlice";
import { ToastProvider } from "@/contexts/ToastContext";
import { AuditTrailPage } from "./AuditTrailPage";
import { ADMIN_NAV_ITEMS, ADMIN_GROUP_ORDER } from "@/config/adminNavItems";
import * as auditApi from "@/api/auditTrail";

vi.mock("@/api/auditTrail");

function renderWithProviders(component: React.ReactElement) {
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
        username: "alice.admin",
        expiresAt: null,
        refreshToken: null,
        roles: ["xpos-admin"],
      },
      orgContext: {
        orgId: "org-1",
        orgName: "Test Org",
        businessId: null,
        businessName: null,
        branchId: null,
        branchName: null,
        terminalId: null,
        terminalCode: null,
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
        <ToastProvider>
          <MemoryRouter>{component}</MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    </Provider>
  );
}

describe("AuditTrailPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(auditApi.fetchAuditSettings).mockResolvedValue({
      auditTrailEnabled: true,
      auditRetentionDays: 365,
      permissions: [],
      currentUserPermissions: [
        "VIEW_AUDIT_TRAIL",
        "VIEW_AUDIT_EVENT_DETAILS",
        "EXPORT_AUDIT_TRAIL",
      ],
    });
  });

  it("renders summary metrics, table rows, and opens detail drawer with before/after diff", async () => {
    vi.mocked(auditApi.fetchAuditSummary).mockResolvedValue({
      totalEvents: 42,
      successCount: 38,
      failureCount: 2,
      deniedCount: 2,
      partialSuccessCount: 0,
      activeUsersCount: 5,
    });

    const sampleRow: auditApi.AuditLogItem = {
      id: "log-1",
      orgId: "org-1",
      branchId: null,
      terminalId: null,
      actorStaffUserId: "staff-1",
      action: "UPDATE",
      entityType: "CATEGORY",
      entityId: "cat-1",
      beforeJson: { name: "Finance" },
      afterJson: { name: "Human Resources" },
      createdAt: "2026-12-13T10:00:00Z",
      actorType: "USER",
      actorIamUserId: "user-1",
      actorDisplayName: "alice.admin",
      module: "CATALOG",
      resourceDisplayName: "Human Resources",
      description: "Updated category name",
      changes: [
        {
          field: "name",
          label: "Name",
          previousValue: "Finance",
          newValue: "Human Resources",
          masked: false,
        },
      ],
      outcome: "SUCCESS",
      failureReason: null,
      ipAddress: "192.168.1.50",
      userAgent: "Mozilla/5.0",
      sessionId: "sess-1",
      requestId: "req-123",
      metadataJson: null,
      retentionUntil: null,
    };

    vi.mocked(auditApi.fetchAuditLogs).mockResolvedValue({
      content: [sampleRow],
      totalElements: 1,
      totalPages: 1,
      size: 25,
      number: 0,
      first: true,
      last: true,
    });

    vi.mocked(auditApi.fetchAuditLogDetail).mockResolvedValue(sampleRow);

    renderWithProviders(<AuditTrailPage />);

    await waitFor(() => {
      expect(screen.getByText("42")).toBeInTheDocument();
    });
    expect(screen.getByText("alice.admin")).toBeInTheDocument();
    expect(screen.getByText("Updated category name")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Updated category name"));

    await waitFor(() => {
      expect(screen.getByText("Audit event details")).toBeInTheDocument();
      expect(screen.getByText("Finance")).toBeInTheDocument();
      expect(screen.getByText("Req: req-123")).toBeInTheDocument();
    });
  });

  it("displays unauthorized/disabled message with requestId on error", async () => {
    vi.mocked(auditApi.fetchAuditSummary).mockResolvedValue({
      totalEvents: 0,
      successCount: 0,
      failureCount: 0,
      deniedCount: 0,
      partialSuccessCount: 0,
      activeUsersCount: 0,
    });
    vi.mocked(auditApi.fetchAuditLogs).mockRejectedValue({
      code: "AUDIT_PERMISSION_DENIED",
      message: "You do not have permission (VIEW_AUDIT_TRAIL) to perform this action.",
      requestId: "req-err-999",
    });

    renderWithProviders(<AuditTrailPage />);

    await waitFor(() => {
      expect(screen.getByText("Audit trail unavailable")).toBeInTheDocument();
    });
    expect(screen.getByText(/VIEW_AUDIT_TRAIL/)).toBeInTheDocument();
    expect(screen.getByText("req-err-999")).toBeInTheDocument();
  });

  it("places Audit trail immediately before Settings in sidebar group order", () => {
    const auditIdx = ADMIN_GROUP_ORDER.indexOf("Audit");
    const settingsIdx = ADMIN_GROUP_ORDER.indexOf("Settings");
    expect(auditIdx).toBeGreaterThan(-1);
    expect(settingsIdx).toBe(auditIdx + 1);

    const auditNav = ADMIN_NAV_ITEMS.find((i) => i.to === "/admin/audit-trail");
    expect(auditNav).toBeDefined();
    expect(auditNav?.group).toBe("Audit");
    expect(auditNav?.canHide).toBe(true);
  });
});
