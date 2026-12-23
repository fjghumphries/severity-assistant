import { type Profile, type RoleRegistry } from "../types/registry";
import { listProfiles } from "./profiles";

/** Sets an optional registry field, or removes it when the value is undefined (so it is never stored as null). */
export function setOrDelete<K extends keyof RoleRegistry>(
  target: RoleRegistry,
  key: K,
  value: RoleRegistry[K] | undefined,
): void {
  if (value === undefined) delete target[key];
  else target[key] = value;
}

/** Registry-level facts about the profiles, saved together with them. A missing key keeps what is
 * stored; `null` clears it. The catch-all is ONE field, so two catch-alls cannot be stored. */
export interface ProfilesPatch {
  /** New settings for the first profile (it is the registry's own fields). */
  firstProfile?: Pick<
    RoleRegistry,
    "routeMatcher" | "defaultSeverity" | "securityContext"
  >;
  catchAllProfileId?: string | null;
  defaultProfileName?: string | null;
  defaultProfileRemoved?: boolean;
  /** The order of the specific profiles; `null` clears it (back to the listing order). */
  profileOrder?: string[] | null;
}

/** The stored registry with new profiles and the patch applied; pure. Dangling ids are dropped. */
export function applyProfilesPatch(
  base: RoleRegistry,
  profiles: Profile[],
  patch: ProfilesPatch,
): RoleRegistry {
  const next: RoleRegistry = { ...base, profiles };
  if (patch.firstProfile) {
    next.routeMatcher = patch.firstProfile.routeMatcher;
    next.defaultSeverity = patch.firstProfile.defaultSeverity;
    next.securityContext = patch.firstProfile.securityContext;
  }
  if ("catchAllProfileId" in patch)
    setOrDelete(
      next,
      "catchAllProfileId",
      patch.catchAllProfileId || undefined,
    );
  if ("defaultProfileName" in patch)
    setOrDelete(
      next,
      "defaultProfileName",
      patch.defaultProfileName?.trim() || undefined,
    );
  if (patch.defaultProfileRemoved !== undefined)
    setOrDelete(
      next,
      "defaultProfileRemoved",
      patch.defaultProfileRemoved || undefined,
    );
  if ("profileOrder" in patch)
    setOrDelete(
      next,
      "profileOrder",
      patch.profileOrder && patch.profileOrder.length > 0
        ? patch.profileOrder
        : undefined,
    );
  // Ids of profiles that are gone are dropped from the order, never left behind.
  if (next.profileOrder) {
    const known = new Set(listProfiles(next).map((p) => p.id));
    const kept = next.profileOrder.filter((id) => known.has(id));
    setOrDelete(next, "profileOrder", kept.length > 0 ? kept : undefined);
  }
  // A catch-all that is no longer a profile is dropped, never left pointing at nothing.
  if (
    next.catchAllProfileId &&
    !listProfiles(next).some((p) => p.id === next.catchAllProfileId)
  )
    setOrDelete(next, "catchAllProfileId", undefined);
  return next;
}
