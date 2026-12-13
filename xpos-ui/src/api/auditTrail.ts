import { apiFetch, getApiBaseUrl } from "./client";
import type { PageResponse } from "@/types/api";

export type AuditActorType = "USER" | "SYSTEM" | "SERVICE";
export type AuditOutcome = "SUCCESS" | "FAILURE" | "DENIED" | "PARTIAL_SUCCESS";
export type AuditPermission =
  | "VIEW_AUDIT_TRAIL"
  | "VIEW_AUDIT_EVENT_DETAILS"
  | "EXPORT_AUDIT_TRAIL"
  | "VIEW_SENSITIVE_AUDIT_FIELDS"
  | "MANAGE_AUDIT_SETTINGS";

export interface AuditFieldChange {
  field: string;
  label: string;
  previousValue: unknown;
  newValue: unknown;
  masked: boolean;
}

export interface AuditLogItem {
  id: string;
  orgId: string | null;
  branchId: string | null;
  terminalId: string | null;
  actorStaffUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  beforeJson: Record<string, unknown> | null;
  afterJson: Record<string, unknown> | null;
  createdAt: string;
  actorType: AuditActorType;
  actorIamUserId: string | null;
  actorDisplayName: string | null;
  module: string;
  resourceDisplayName: string | null;
  description: string | null;
  changes: AuditFieldChange[];
  outcome: AuditOutcome;
  failureReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  sessionId: string | null;
  requestId: string | null;
  metadataJson: Record<string, unknown> | null;
  retentionUntil: string | null;
}

export interface AuditSummaryResponse {
  totalEvents: number;
  successCount: number;
  failureCount: number;
  deniedCount: number;
  partialSuccessCount: number;
  activeUsersCount: number;
}

export interface AuditLogQueryParams {
  branchId?: string;
  actorStaffUserId?: string;
  actorType?: AuditActorType;
  action?: string;
  module?: string;
  entityType?: string;
  outcome?: AuditOutcome;
  from?: string;
  to?: string;
  ipAddress?: string;
  search?: string;
  page?: number;
  size?: number;
  sort?: string;
}

export interface StaffPermissionItem {
  id: string;
  staffUserId: string;
  username: string;
  permission: AuditPermission;
  granted: boolean;
}

export interface AuditSettingsResponse {
  auditTrailEnabled: boolean;
  auditRetentionDays: number;
  permissions: StaffPermissionItem[];
  currentUserPermissions: AuditPermission[];
}

function buildQueryString(params: AuditLogQueryParams): string {
  const sp = new URLSearchParams();
  if (params.branchId) sp.set("branchId", params.branchId);
  if (params.actorStaffUserId) sp.set("actorStaffUserId", params.actorStaffUserId);
  if (params.actorType) sp.set("actorType", params.actorType);
  if (params.action) sp.set("action", params.action);
  if (params.module) sp.set("module", params.module);
  if (params.entityType) sp.set("entityType", params.entityType);
  if (params.outcome) sp.set("outcome", params.outcome);
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.ipAddress) sp.set("ipAddress", params.ipAddress);
  if (params.search) sp.set("search", params.search);
  if (params.page !== undefined) sp.set("page", String(params.page));
  if (params.size !== undefined) sp.set("size", String(params.size));
  if (params.sort) sp.set("sort", params.sort);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export async function fetchAuditLogs(
  token: string | null,
  orgId: string,
  params: AuditLogQueryParams = {}
): Promise<PageResponse<AuditLogItem>> {
  return apiFetch<PageResponse<AuditLogItem>>(
    `/api/v1/admin/orgs/${orgId}/audit-logs${buildQueryString(params)}`,
    { token }
  );
}

export async function fetchAuditSummary(
  token: string | null,
  orgId: string,
  params: Pick<AuditLogQueryParams, "branchId" | "from" | "to"> = {}
): Promise<AuditSummaryResponse> {
  return apiFetch<AuditSummaryResponse>(
    `/api/v1/admin/orgs/${orgId}/audit-logs/summary${buildQueryString(params)}`,
    { token }
  );
}

export async function fetchAuditLogDetail(
  token: string | null,
  orgId: string,
  logId: string
): Promise<AuditLogItem> {
  return apiFetch<AuditLogItem>(
    `/api/v1/admin/orgs/${orgId}/audit-logs/${logId}`,
    { token }
  );
}

export async function downloadAuditLogsCsv(
  token: string | null,
  orgId: string,
  params: AuditLogQueryParams = {}
): Promise<void> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}/api/v1/admin/orgs/${orgId}/audit-logs/export${buildQueryString(params)}`;
  const headers: Record<string, string> = {};
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const text = await res.text();
    let msg = `Export failed (${res.status})`;
    try {
      const parsed = JSON.parse(text);
      if (parsed?.message) msg = parsed.message;
    } catch {
      // ignore non-json
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function fetchAuditSettings(
  token: string | null,
  orgId: string
): Promise<AuditSettingsResponse> {
  return apiFetch<AuditSettingsResponse>(
    `/api/v1/admin/orgs/${orgId}/audit-settings`,
    { token }
  );
}

export async function updateAuditSettings(
  token: string | null,
  orgId: string,
  payload: { auditTrailEnabled: boolean; auditRetentionDays: number }
): Promise<AuditSettingsResponse> {
  return apiFetch<AuditSettingsResponse>(
    `/api/v1/admin/orgs/${orgId}/audit-settings`,
    {
      method: "PUT",
      token,
      body: payload,
    }
  );
}

export async function updateStaffAuditPermission(
  token: string | null,
  orgId: string,
  payload: { staffUserId: string; permission: AuditPermission; granted: boolean }
): Promise<StaffPermissionItem> {
  return apiFetch<StaffPermissionItem>(
    `/api/v1/admin/orgs/${orgId}/audit-settings/permissions`,
    {
      method: "PUT",
      token,
      body: payload,
    }
  );
}

export async function recordSessionAuditEvent(
  token: string | null,
  payload: {
    orgId?: string | null;
    branchId?: string | null;
    action: "LOGIN" | "LOGOUT" | "SESSION_EXPIRED" | "SESSION_TERMINATED" | "TOKEN_RENEWED";
    description?: string;
  }
): Promise<void> {
  try {
    await apiFetch<void>("/api/v1/me/audit-session", {
      method: "POST",
      token,
      body: payload,
    });
  } catch {
    // Session audit should never block logout/navigation
  }
}
