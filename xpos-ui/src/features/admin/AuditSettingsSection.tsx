import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useAppSelector } from "@/hooks/useAppSelector";
import { selectToken } from "@/store/selectors/authSelectors";
import { selectOrgId } from "@/store/selectors/orgContextSelectors";
import { useNavVisibilityContext } from "@/contexts/NavVisibilityContext";
import { useToast } from "@/contexts/ToastContext";
import {
  fetchAuditSettings,
  updateAuditSettings,
  updateStaffAuditPermission,
  type AuditPermission,
} from "@/api/auditTrail";
import { fetchStaffUsers } from "@/api/staffUsers";
import { Button, Badge } from "@/components/ui";

const ALL_PERMISSIONS: { key: AuditPermission; label: string; description: string }[] = [
  {
    key: "VIEW_AUDIT_TRAIL",
    label: "View audit trail",
    description: "Access the Audit trail page and search events",
  },
  {
    key: "VIEW_AUDIT_EVENT_DETAILS",
    label: "View event details",
    description: "Open the detail drawer and view field-by-field diffs",
  },
  {
    key: "EXPORT_AUDIT_TRAIL",
    label: "Export audit trail",
    description: "Download filtered audit logs as CSV",
  },
  {
    key: "VIEW_SENSITIVE_AUDIT_FIELDS",
    label: "View sensitive fields",
    description: "View unmasked phone, email, and tax identifiers in diffs",
  },
  {
    key: "MANAGE_AUDIT_SETTINGS",
    label: "Manage audit settings",
    description: "Enable/disable audit trail, retention, and staff permissions",
  },
];

export function AuditSettingsSection() {
  const token = useAppSelector(selectToken);
  const orgId = useAppSelector(selectOrgId);
  const queryClient = useQueryClient();
  const { setAdminVisible, adminVisibility } = useNavVisibilityContext();
  const toast = useToast();

  const settingsQuery = useQuery({
    queryKey: ["audit-settings", orgId],
    queryFn: () => fetchAuditSettings(token, orgId!),
    enabled: Boolean(orgId && token),
  });

  const staffQuery = useQuery({
    queryKey: ["staff-users-audit-settings", orgId],
    queryFn: () => fetchStaffUsers(token, orgId!, { size: 100 }),
    enabled: Boolean(orgId && token),
  });

  const [enabled, setEnabled] = useState(true);
  const [retentionDays, setRetentionDays] = useState(365);

  useEffect(() => {
    if (settingsQuery.data) {
      setEnabled(settingsQuery.data.auditTrailEnabled);
      setRetentionDays(settingsQuery.data.auditRetentionDays);
    }
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: (payload: { auditTrailEnabled: boolean; auditRetentionDays: number }) =>
      updateAuditSettings(token, orgId!, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(["audit-settings", orgId], data);
      setAdminVisible("/admin/audit-trail", data.auditTrailEnabled);
      toast.success("Audit trail settings saved");
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to save audit settings");
    },
  });

  const permissionMutation = useMutation({
    mutationFn: (payload: { staffUserId: string; permission: AuditPermission; granted: boolean }) =>
      updateStaffAuditPermission(token, orgId!, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["audit-settings", orgId] });
      toast.success("Staff audit permission updated");
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Failed to update permission");
    },
  });

  if (!orgId) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Select an organization to configure audit trail settings.
      </p>
    );
  }

  const sidebarVisible = adminVisibility["/admin/audit-trail"] !== false;
  const staffList = staffQuery.data?.content ?? [];
  const overrides = settingsQuery.data?.permissions ?? [];
  const canManage =
    settingsQuery.data?.currentUserPermissions?.includes("MANAGE_AUDIT_SETTINGS") ?? true;

  const getOverride = (staffUserId: string, perm: AuditPermission): boolean | undefined => {
    return overrides.find((o) => o.staffUserId === staffUserId && o.permission === perm)?.granted;
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 text-primary-600 dark:text-primary-400" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Audit trail visibility &amp; retention
              </h3>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Show or hide the Audit trail menu in the sidebar and enforce backend access control.
              </p>
            </div>
          </div>
          <Badge variant={enabled && sidebarVisible ? "success" : "neutral"}>
            {enabled && sidebarVisible ? "Enabled" : "Disabled"}
          </Badge>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                Enable audit trail
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Displays Audit trail before Settings and enables audit APIs
              </div>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              disabled={!canManage || saveMutation.isPending}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
            />
          </label>

          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
            <label
              htmlFor="audit-retention-days"
              className="block text-sm font-medium text-slate-900 dark:text-white"
            >
              Retention period (days)
            </label>
            <input
              id="audit-retention-days"
              type="number"
              min={7}
              max={3650}
              value={retentionDays}
              disabled={!canManage || saveMutation.isPending}
              onChange={(e) => setRetentionDays(Number(e.target.value) || 365)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-700 dark:text-white"
            />
          </div>
        </div>

        {canManage && (
          <div className="mt-4 flex justify-end">
            <Button
              variant="primary"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() =>
                saveMutation.mutate({
                  auditTrailEnabled: enabled,
                  auditRetentionDays: retentionDays,
                })
              }
            >
              {saveMutation.isPending ? "Saving…" : "Save audit settings"}
            </Button>
          </div>
        )}
      </div>

      {/* Granular Staff Audit Permissions */}
      {canManage && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Staff audit permissions
          </h3>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Grant or restrict granular audit capabilities per staff member.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-700">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-700">
                  <th className="px-3 py-[3px] text-left font-medium text-slate-600 dark:text-slate-300">
                    Staff user
                  </th>
                  {ALL_PERMISSIONS.map((p) => (
                    <th
                      key={p.key}
                      title={p.description}
                      className="px-3 py-[3px] text-center font-medium text-slate-600 dark:text-slate-300"
                    >
                      {p.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {staffList.length === 0 ? (
                  <tr>
                    <td
                      colSpan={ALL_PERMISSIONS.length + 1}
                      className="px-3 py-4 text-center text-slate-500 dark:text-slate-400"
                    >
                      No staff users found in this organization.
                    </td>
                  </tr>
                ) : (
                  staffList.map((staff) => (
                    <tr key={staff.id} className="bg-white dark:bg-slate-800">
                      <td className="px-3 py-[3px] font-normal text-slate-600 dark:text-slate-400">
                        {staff.username ?? staff.iamUserId}
                      </td>
                      {ALL_PERMISSIONS.map((p) => {
                        const override = getOverride(staff.id, p.key);
                        const checked = override ?? false;
                        return (
                          <td key={p.key} className="px-3 py-[3px] text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={permissionMutation.isPending}
                              onChange={(e) =>
                                permissionMutation.mutate({
                                  staffUserId: staff.id,
                                  permission: p.key,
                                  granted: e.target.checked,
                                })
                              }
                              aria-label={`${p.label} for ${staff.username ?? staff.id}`}
                              className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
