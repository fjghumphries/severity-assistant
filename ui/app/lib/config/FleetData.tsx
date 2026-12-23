import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  readLivePipelines,
  readTenantDeployState,
  type TenantDeployState,
} from "../deploy/pipelineApi";
import type { LivePipeline } from "../deploy/plan";
import { profilesWithPendingChanges } from "./pendingChanges";
import { effectiveRegistry, listProfiles } from "./profiles";
import { useSharedRegistry } from "./ProfileContext";
import type { ProfileRulesRead } from "./readAllRules";
import { useRefetchOnStatePrefix } from "./stateEvents";
import { useAllRules } from "./useAllRules";

interface FleetDataValue {
  /** Every profile's rules, one read. Null until the first read finishes. */
  rules: ProfileRulesRead[] | null;
  refetchRules: () => Promise<void>;
  /** What is deployed and routed in the tenant. Null until the first read finishes. */
  tenant: TenantDeployState | null;
  refetchTenant: () => Promise<void>;
  /** Profiles with changes that are not deployed yet. Empty until the reads finish. */
  pending: Set<string>;
}

const NO_PENDING = new Set<string>();

const FleetDataContext = createContext<FleetDataValue>({
  rules: null,
  refetchRules: async () => {},
  tenant: null,
  refetchTenant: async () => {},
  pending: NO_PENDING,
});

/**
 * The reads several screens share, done once for the whole app: every profile's rules (one App State
 * key each), what the tenant has deployed and routed (two settings reads), and from those plus the
 * live pipelines, which profiles have changes not deployed yet. Before this each of the top bar, the
 * profile list, the Profiles table, Settings and the status hooks read them on its own, and every
 * save refetched all of them.
 *
 * Refetches follow the app's state events: any save re-reads the tenant and the pending set (a
 * publish announces itself through `DEPLOYMENT_CHANGED_KEY`), and a save of any profile's rules
 * re-reads the rules.
 */
export const FleetDataProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { registry } = useSharedRegistry();
  const { data: rules, refetch: refetchRules } = useAllRules(registry);

  const [tenant, setTenant] = useState<TenantDeployState | null>(null);
  const refetchTenant = useCallback(async () => {
    setTenant(await readTenantDeployState());
  }, []);
  useEffect(() => {
    void refetchTenant();
  }, [refetchTenant]);
  useRefetchOnStatePrefix("severity-assistant.", refetchTenant);

  const [live, setLive] = useState<Map<string, LivePipeline> | null>(null);
  const loadLive = useCallback(async () => {
    if (!registry) return;
    const ids = listProfiles(registry).map(
      (p) => effectiveRegistry(registry, p.id).pipelineCustomId,
    );
    try {
      setLive(await readLivePipelines(ids));
    } catch {
      setLive(null);
    }
  }, [registry]);
  useEffect(() => {
    void loadLive();
  }, [loadLive]);
  useRefetchOnStatePrefix("severity-assistant.", loadLive);

  const pending = useMemo(
    () =>
      registry && rules && live
        ? profilesWithPendingChanges(registry, rules, live)
        : NO_PENDING,
    [registry, rules, live],
  );

  const value = useMemo(
    () => ({ rules, refetchRules, tenant, refetchTenant, pending }),
    [rules, refetchRules, tenant, refetchTenant, pending],
  );
  return (
    <FleetDataContext.Provider value={value}>
      {children}
    </FleetDataContext.Provider>
  );
};

export const useFleetData = (): FleetDataValue => useContext(FleetDataContext);
