/**
 * The order of profiles. Routing is first-match-wins, so the order decides which profile takes an
 * event when two matchers both fit it. The specific profiles are ordered by the user; the catch-all
 * is always last, by construction. Pure -- no SDK or React imports.
 */

import type { RoleRegistry } from "../types/registry";
import { catchAllId, effectiveRegistry, listProfiles } from "./profiles";

/** Every profile id in the order their routes should have: the specific profiles in the stored
 * order (those not listed, such as a new profile, last among them), then the catch-all. */
export function orderedProfileIds(
  registry: RoleRegistry | null | undefined,
): string[] {
  const catchAll = catchAllId(registry);
  const specific = listProfiles(registry)
    .map((p) => p.id)
    .filter((id) => id !== catchAll);
  const known = new Set(specific);
  const listed: string[] = [];
  for (const id of registry?.profileOrder ?? []) {
    if (known.has(id) && !listed.includes(id)) listed.push(id);
  }
  const rest = specific.filter((id) => !listed.includes(id));
  return [...listed, ...rest, ...(catchAll ? [catchAll] : [])];
}

/** The specific profiles' order after moving `id` up (-1) or down (+1) one place, or null when it
 * cannot move (the catch-all, an unknown id, or already at that end). The result is the full
 * order without the catch-all, ready to store as `profileOrder`. */
export function moveProfile(
  registry: RoleRegistry | null | undefined,
  id: string,
  delta: -1 | 1,
): string[] | null {
  const catchAll = catchAllId(registry);
  const specific = orderedProfileIds(registry).filter((x) => x !== catchAll);
  const at = specific.indexOf(id);
  const to = at + delta;
  if (at === -1 || to < 0 || to >= specific.length) return null;
  const next = [...specific];
  [next[at], next[to]] = [next[to], next[at]];
  return next;
}

/** 1 -> "1st", 2 -> "2nd", 11 -> "11th", 22 -> "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** The pipeline object ids of the profiles that are deployed, in profile order: what the routing
 * code compares the live route list with. `pipelines` maps pipeline customId to settings objectId. */
export function routeOrderIds(
  registry: RoleRegistry,
  pipelines: ReadonlyMap<string, string>,
): string[] {
  return orderedProfileIds(registry).flatMap((id) => {
    const objectId = pipelines.get(
      effectiveRegistry(registry, id).pipelineCustomId,
    );
    return objectId ? [objectId] : [];
  });
}
