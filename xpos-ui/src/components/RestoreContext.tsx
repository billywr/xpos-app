import { useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "@/hooks/useAppSelector";
import { useAppDispatch } from "@/hooks/useAppDispatch";
import { setOrg, setBranch, setTerminal, clearContext } from "@/store/slices/orgContextSlice";
import { selectToken } from "@/store/selectors/authSelectors";
import {
  selectOrgId,
  selectBranchId,
  selectTerminalId,
} from "@/store/selectors/orgContextSelectors";
import {
  getStoredContext,
  clearStoredContext,
  setStoredAdminContext,
  setStoredContext,
} from "@/utils/contextStorage";
import { resolveOperatorContext } from "@/utils/resolveOperatorContext";
import { useActiveOrgs } from "@/hooks/useActiveOrgs";
import { fetchBranches } from "@/api/branches";
import { filterNonDeletedBranches } from "@/types/org";
import { prefetchRouteData } from "@/utils/prefetchRouteData";

/**
 * On mount: if user is authenticated and has no org context:
 * 1) Restore from sessionStorage when persisted context exists and org is still active.
 * 2) Otherwise auto-select first active org + first branch to avoid blank pages
 *    (e.g. Analytics, Revenue).
 * 3) When org/branch/terminal are each unique, auto-resolve full operator context.
 */
export function RestoreContext() {
  const token = useAppSelector(selectToken);
  const orgId = useAppSelector(selectOrgId);
  const branchId = useAppSelector(selectBranchId);
  const terminalId = useAppSelector(selectTerminalId);
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { orgs: activeOrgs } = useActiveOrgs();
  const activeOrgIds = useMemo(
    () => new Set(activeOrgs.map((o) => o.id)),
    [activeOrgs]
  );
  const firstOrg = activeOrgs[0] ?? null;

  const { data: branchesData } = useQuery({
    queryKey: ["branches-auto", token, firstOrg?.id],
    queryFn: () => fetchBranches(token, firstOrg!.id, { size: 100 }),
    enabled:
      Boolean(token) &&
      !orgId &&
      Boolean(firstOrg) &&
      !getStoredContext(),
  });
  const branches = useMemo(
    () => filterNonDeletedBranches(branchesData?.content ?? []),
    [branchesData?.content]
  );
  const firstBranch = branches[0] ?? null;

  const needsFullResolve = Boolean(token) && !terminalId;

  const { data: resolvedContext } = useQuery({
    queryKey: ["resolve-operator-context", token],
    queryFn: () => resolveOperatorContext(token),
    enabled: needsFullResolve && Boolean(token),
    staleTime: Infinity,
    retry: false,
  });

  // Restore stored context immediately without waiting for activeOrgs to load
  useEffect(() => {
    if (!token || orgId) return;
    const ctx = getStoredContext();
    if (!ctx) return;
    dispatch(setOrg({ orgId: ctx.orgId, orgName: ctx.orgName }));
    dispatch(setBranch({ branchId: ctx.branchId, branchName: ctx.branchName }));
    dispatch(setTerminal({ terminalId: ctx.terminalId, terminalName: ctx.terminalName }));
  }, [token, orgId, dispatch]);

  // Validate restored context once activeOrgs resolves
  useEffect(() => {
    if (!token || activeOrgs.length === 0) return;
    const ctx = getStoredContext();
    if (!ctx) return;
    if (!activeOrgIds.has(ctx.orgId)) {
      clearStoredContext();
      if (orgId === ctx.orgId) {
        dispatch(clearContext());
      }
    }
  }, [token, orgId, activeOrgs.length, activeOrgIds, dispatch]);

  useEffect(() => {
    if (!token || orgId || !firstOrg || getStoredContext()) return;
    dispatch(setOrg({ orgId: firstOrg.id, orgName: firstOrg.name }));
    if (firstBranch) {
      dispatch(setBranch({ branchId: firstBranch.id, branchName: firstBranch.name }));
      setStoredAdminContext({
        orgId: firstOrg.id,
        orgName: firstOrg.name,
        branchId: firstBranch.id,
        branchName: firstBranch.name,
      });
    }
  }, [token, orgId, firstOrg, firstBranch, dispatch]);

  useEffect(() => {
    if (!resolvedContext || terminalId) return;
    dispatch(
      setOrg({ orgId: resolvedContext.orgId, orgName: resolvedContext.orgName })
    );
    dispatch(
      setBranch({
        branchId: resolvedContext.branchId,
        branchName: resolvedContext.branchName,
      })
    );
    dispatch(
      setTerminal({
        terminalId: resolvedContext.terminalId,
        terminalName: resolvedContext.terminalName,
      })
    );
    setStoredContext(resolvedContext);
  }, [resolvedContext, terminalId, dispatch]);

  // Background prefetch of core catalog/dashboard queries once org context is ready
  useEffect(() => {
    if (!token || !orgId) return;
    prefetchRouteData(queryClient, "/admin/items", token, orgId, branchId);
  }, [queryClient, token, orgId, branchId]);

  return null;
}
