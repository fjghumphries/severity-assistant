import { useMemo } from "react";

import { describeRouteStateFor } from "../deploy/routing";
import { profileStatusKey, type ProfileStatusKey } from "../fleet/fleet";
import { useFleetData } from "./FleetData";
import { useSharedRegistry } from "./ProfileContext";
import { effectiveRegistry, listProfiles } from "./profiles";
import { useCannotReadPipelines } from "./SettingsAccess";
import { usePendingProfiles } from "./usePendingProfiles";

/**
 * Where each profile stands in the tenant (deployed, routed, live...), from two small settings
 * reads, for the status dots in the profile list. Does not compile or diff, so it never says "out
 * of date" the way the Pipeline screen does. Statuses are "loading" until the reads finish.
 */
export function useProfileStatuses(): Map<string, ProfileStatusKey> {
  const { registry } = useSharedRegistry();
  const pending = usePendingProfiles();
  const cannotRead = useCannotReadPipelines();
  const { tenant } = useFleetData();
  // Both reads must have worked: with one missing, "not deployed" would be a guess.
  const live = useMemo(
    () =>
      tenant?.pipelines && tenant.routing
        ? { pipelines: tenant.pipelines, routing: tenant.routing }
        : null,
    [tenant],
  );

  return useMemo(() => {
    const out = new Map<string, ProfileStatusKey>();
    if (!registry) return out;
    for (const p of listProfiles(registry)) {
      // The catch-all always matches every event, so ask for the effective registry's matcher.
      const eff = effectiveRegistry(registry, p.id);
      const profile = {
        customId: eff.pipelineCustomId,
        matcher: eff.routeMatcher,
      };
      // An empty settings list is what a missing read grant looks like: say so, do not call it "not deployed".
      const objectId = live?.pipelines.get(profile.customId);
      out.set(
        p.id,
        profileStatusKey({
          cannotRead,
          deployed: live ? Boolean(objectId) : null,
          route:
            live && objectId
              ? describeRouteStateFor(live.routing, objectId, profile.matcher)
                  .state
              : null,
          pending: pending.has(p.id),
        }),
      );
    }
    return out;
  }, [registry, live, pending, cannotRead]);
}
