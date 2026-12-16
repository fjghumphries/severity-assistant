import { effectiveRegistry, listProfiles } from "../config/profiles";
import type { RoleRegistry } from "../types/registry";

/**
 * Which past events the Quickstart looks at for one profile. A profile matcher only uses functions
 * that are also DQL (`matchesValue`, `matchesPhrase`, `isNull`, `and`/`or`/`not`), so it can filter
 * `dt.davis.events` as it is. This is an estimate, not the route itself: an event that a route
 * higher up takes still counts, and the matcher sees fields before processing while stored events
 * show them after.
 *
 * - `matcher`: the profile's own matcher.
 * - `everything`: the matcher is `true` (an older first profile), so every event.
 * - `catch-all`: every event no other profile's matcher takes (`filter` null when there is no
 *   other profile with a matcher).
 * - `no-matcher`: the profile has no matcher yet, so it takes nothing and there is nothing to look at.
 */
export type QuickstartScope =
  | { kind: "matcher"; filter: string }
  | { kind: "everything"; filter: null }
  | { kind: "catch-all"; filter: string | null }
  | { kind: "no-matcher"; filter: null };

const isEverything = (m: string) => m.trim().toLowerCase() === "true";

export function quickstartScope(
  shared: RoleRegistry,
  profileId: string,
): QuickstartScope {
  const profiles = listProfiles(shared);
  const self = profiles.find((p) => p.id === profileId);
  if (self?.catchAll) {
    const others = profiles
      .filter((p) => p.id !== profileId)
      .map((p) => effectiveRegistry(shared, p.id).routeMatcher.trim())
      .filter((m) => m !== "");
    return {
      kind: "catch-all",
      filter:
        others.length === 0
          ? null
          : others.map((m) => `not (${m})`).join(" and "),
    };
  }
  const matcher = effectiveRegistry(shared, profileId).routeMatcher.trim();
  if (matcher === "") return { kind: "no-matcher", filter: null };
  if (isEverything(matcher)) return { kind: "everything", filter: null };
  return { kind: "matcher", filter: matcher };
}
