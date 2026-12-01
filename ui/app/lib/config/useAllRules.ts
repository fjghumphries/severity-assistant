import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { RoleRegistry } from "../types/registry";
import { listProfiles } from "./profiles";
import { readAllRulesChecked, type ProfileRulesRead } from "./readAllRules";
import { useRefetchOnStatePrefix } from "./stateEvents";

/**
 * Every profile's rules in one read (one App State key per profile), for the fleet views. `null`
 * until the first read finishes; it refetches when a profile is added or renamed, and whenever any
 * profile's rules are saved.
 */
export function useAllRules(registry: RoleRegistry | null) {
  const [data, setData] = useState<ProfileRulesRead[] | null>(null);
  const latest = useRef(registry);
  useEffect(() => {
    latest.current = registry;
  });

  // Identity of the profile list, so an unrelated registry change does not trigger N reads.
  const profilesKey = useMemo(
    () =>
      registry
        ? listProfiles(registry)
            .map((p) => `${p.id}\u0000${p.name}`)
            .join("\u0001")
        : "",
    [registry],
  );

  const refetch = useCallback(async () => {
    const reg = latest.current;
    if (!reg) return;
    setData(await readAllRulesChecked(reg));
  }, []);

  useEffect(() => {
    if (profilesKey !== "") void refetch();
  }, [profilesKey, refetch]);

  useRefetchOnStatePrefix("severity-assistant.rules.", refetch);

  return { data, refetch };
}
