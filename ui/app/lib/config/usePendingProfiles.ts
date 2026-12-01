import { useCallback, useEffect, useMemo, useState } from "react";

import { readLivePipelines } from "../deploy/pipelineApi";
import type { LivePipeline } from "../deploy/plan";
import { profilesWithPendingChanges } from "./pendingChanges";
import { effectiveRegistry, listProfiles } from "./profiles";
import { useSharedRegistry } from "./ProfileContext";
import { useRefetchOnStatePrefix } from "./stateEvents";
import { useAllRules } from "./useAllRules";

/**
 * Which profiles have changes that are not deployed yet: one read of the live pipelines plus every
 * profile's rules, compiled and compared locally. Empty until both reads finish. It re-reads after
 * any save or deployment change, so it follows a publish.
 */
export function usePendingProfiles(): Set<string> {
  const { registry } = useSharedRegistry();
  const { data: allRules } = useAllRules(registry);
  const [live, setLive] = useState<Map<string, LivePipeline> | null>(null);

  const load = useCallback(async () => {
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
    void load();
  }, [load]);
  useRefetchOnStatePrefix("severity-assistant.", load);

  return useMemo(
    () =>
      registry && allRules && live
        ? profilesWithPendingChanges(registry, allRules, live)
        : new Set<string>(),
    [registry, allRules, live],
  );
}
