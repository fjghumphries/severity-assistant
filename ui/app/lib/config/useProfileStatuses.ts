import { useCallback, useEffect, useMemo, useState } from "react";

import { readPipelineIndex, readRouting } from "../deploy/pipelineApi";
import { describeRouteStateFor } from "../deploy/routing";
import type { ProfileStatusKey } from "../fleet/fleet";
import { useSharedRegistry } from "./ProfileContext";
import { effectiveRegistry, listProfiles } from "./profiles";
import { useCannotReadPipelines } from "./SettingsAccess";
import { useRefetchOnStatePrefix } from "./stateEvents";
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
  const [live, setLive] = useState<{
    pipelines: Map<string, string>;
    routing: Parameters<typeof describeRouteStateFor>[0];
  } | null>(null);

  const load = useCallback(async () => {
    const [pipelines, routing] = await Promise.allSettled([
      readPipelineIndex(),
      readRouting(),
    ]);
    if (pipelines.status !== "fulfilled" || routing.status !== "fulfilled") {
      setLive(null);
      return;
    }
    setLive({
      pipelines: pipelines.value,
      routing: routing.value.value.routingEntries.map((e) => ({
        ...e,
        description: "",
        pipelineType: "custom",
      })),
    });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  // A save of any profile's settings or rules may change what is deployed.
  useRefetchOnStatePrefix("severity-assistant.", load);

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
      if (cannotRead) {
        out.set(p.id, "no-access");
        continue;
      }
      if (!live) {
        out.set(p.id, "loading");
        continue;
      }
      const objectId = live.pipelines.get(profile.customId);
      if (!objectId) {
        out.set(p.id, "not-deployed");
        continue;
      }
      const state = describeRouteStateFor(
        live.routing,
        objectId,
        profile.matcher,
      ).state;
      // Deployed and not shadowed, but the rules have changed since: say so instead of "live".
      if ((state === "live" || state === "disabled") && pending.has(p.id)) {
        out.set(p.id, "changes-pending");
        continue;
      }
      out.set(
        p.id,
        state === "live"
          ? "live"
          : state === "outdated"
            ? "outdated"
            : state === "shadowed"
              ? "shadowed"
              : "not-routed",
      );
    }
    return out;
  }, [registry, live, pending, cannotRead]);
}
