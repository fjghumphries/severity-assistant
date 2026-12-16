/**
 * Route planning (D6a/D6b/D11): the app owns exactly ONE routing entry, the one whose
 * `pipelineId` is the app pipeline's settings objectId. Routing is first-match-wins and
 * order-dependent, so the entry goes at the TOP; every other entry is left byte-for-byte alone
 * (the old pipeline's route is not edited, it simply sits below ours as a rollback path).
 *
 * Pure, no SDK imports. Reading/writing the routing settings object is in `pipelineApi.ts`.
 */

export interface RoutingEntry {
  description: string;
  enabled: boolean;
  matcher: string;
  pipelineId: string;
  pipelineType: string;
  [key: string]: unknown;
}

export const ROUTE_DESCRIPTION = "Severity Assistant (managed by the app)";

/** Every route the app writes starts with this, which is how managed routes are recognised. */
export const MANAGED_ROUTE_PREFIX = "Severity Assistant";

export type RouteAction = "enable" | "disable";

export interface RoutePlan {
  action: RouteAction;
  entries: RoutingEntry[];
  /** Nothing would change. */
  noChange: boolean;
  /** Enabled entries that ours will sit above: events they used to receive may now be taken by
   * ours instead (only the ones ours matches -- all of them if the matcher is "true"). */
  shadowing: RoutingEntry[];
  /** Enabled entries above ours that would swallow its events (silent failure, docs/11). */
  shadowedBy: RoutingEntry[];
  warnings: string[];
}

const isCatchAll = (matcher: string) => matcher.trim().toLowerCase() === "true";

/** Where the app's route goes in the routing list. A specific profile goes first. The catch-all
 * profile goes right after the last other app-managed route, so every specific profile's route is
 * above it and wins; first-match-wins routing then leaves it only the events nobody else took. */
export type RoutePlacement =
  | "first"
  | "after-app-routes"
  /** By the profile order: `byOrder` lists the pipeline object ids of every profile, in order. The
   * entry goes among the app's other entries according to that order; foreign entries keep their
   * relative positions. */
  | { byOrder: string[] };

/** Where an entry goes among `others` so the app's entries follow `order`: just before the first
 * app entry that comes later in the order, else just after the last one, else first. */
function indexByOrder(
  others: RoutingEntry[],
  order: string[],
  ownId: string,
): number {
  const rank = new Map(order.map((id, i) => [id, i]));
  const mine = rank.get(ownId);
  if (mine === undefined) return 0;
  let lastBefore = -1;
  for (let i = 0; i < others.length; i += 1) {
    const r = rank.get(others[i].pipelineId);
    if (r === undefined) continue;
    if (r > mine) return i;
    lastBefore = i;
  }
  return lastBefore === -1 ? 0 : lastBefore + 1;
}

/** The app's entries (the ones whose pipeline is in `order`, first occurrence only), in the order
 * they sit in the routing list now. */
function appEntries(current: RoutingEntry[], order: string[]): RoutingEntry[] {
  const own = new Set(order);
  const seen = new Set<string>();
  return current.filter((e) => {
    if (!own.has(e.pipelineId) || seen.has(e.pipelineId)) return false;
    seen.add(e.pipelineId);
    return true;
  });
}

/** True when the app's routes sit in a different order from `order` (pipeline object ids, the
 * profile order). Profiles without a route are skipped: there is nothing to put in order. */
export function routeOrderDiffers(
  current: RoutingEntry[],
  order: string[],
): boolean {
  const actual = appEntries(current, order).map((e) => e.pipelineId);
  const present = new Set(actual);
  const wanted = [...new Set(order)].filter((id) => present.has(id));
  return actual.join("\u0000") !== wanted.join("\u0000");
}

/**
 * Puts the app's routes in `order` by rewriting only the positions they already occupy: the entries
 * swap among the app's own slots, so a route the app does not own never moves and nothing else is
 * touched. Pure; the caller shows the result and asks before writing it.
 */
export function planRouteOrder(
  current: RoutingEntry[],
  order: string[],
): { entries: RoutingEntry[]; changed: boolean } {
  const mine = appEntries(current, order);
  const byId = new Map(mine.map((e) => [e.pipelineId, e]));
  const wanted = [...new Set(order)]
    .filter((id) => byId.has(id))
    .map((id) => byId.get(id) as RoutingEntry);
  const slots = current.flatMap((e, i) => (mine.includes(e) ? [i] : []));
  const entries = [...current];
  slots.forEach((slot, i) => {
    entries[slot] = wanted[i];
  });
  return {
    entries,
    changed: JSON.stringify(entries) !== JSON.stringify(current),
  };
}

const isManaged = (e: RoutingEntry) =>
  e.description.startsWith(MANAGED_ROUTE_PREFIX);

/** True when no other app-managed route sits below the entry for this pipeline (the catch-all must
 * be the last of the app's routes). A missing entry counts as in place: there is nothing to move. */
export function isLastAppRoute(
  entries: RoutingEntry[],
  pipelineObjectId: string,
): boolean {
  const at = entries.findIndex((e) => e.pipelineId === pipelineObjectId);
  if (at === -1) return true;
  return !entries.slice(at + 1).some(isManaged);
}

export function planRoute(
  current: RoutingEntry[],
  pipelineObjectId: string,
  matcher: string,
  action: RouteAction,
  description: string = ROUTE_DESCRIPTION,
  placement: RoutePlacement = "first",
): RoutePlan {
  const ours = current.find((e) => e.pipelineId === pipelineObjectId);
  const others = current.filter((e) => e.pipelineId !== pipelineObjectId);
  const warnings: string[] = [];

  const desired: RoutingEntry = {
    ...(ours ?? {}),
    description,
    enabled: action === "enable",
    matcher,
    pipelineId: pipelineObjectId,
    pipelineType: "custom",
  };

  let at = 0;
  if (typeof placement === "object") {
    at = indexByOrder(others, placement.byOrder, pipelineObjectId);
  } else if (placement === "after-app-routes") {
    const lastManaged = others.map(isManaged).lastIndexOf(true);
    at = lastManaged === -1 ? 0 : lastManaged + 1;
  }
  const entries = [...others.slice(0, at), desired, ...others.slice(at)];
  const same = JSON.stringify(entries) === JSON.stringify(current);

  // Only the routes below ours can lose events to it.
  const below = others.slice(at);
  const shadowing = action === "enable" ? below.filter((e) => e.enabled) : [];
  if (action === "enable" && isCatchAll(matcher) && shadowing.length > 0) {
    warnings.push(
      `Our catch-all route will take every event; ${shadowing.length} enabled route(s) below it will stop receiving anything.`,
    );
  }
  const otherManaged = below.filter((e) => e.enabled && isManaged(e));
  if (action === "enable" && otherManaged.length > 0) {
    warnings.push(
      `${otherManaged.length} other Severity Assistant route(s) are enabled below this one. Routing is first-match-wins, so they only receive events this matcher does not match.`,
    );
  }
  if (action === "enable" && matcher.trim() === "") {
    warnings.push("Route matcher is empty.");
  }
  if (ours && ours.matcher !== matcher) {
    warnings.push(
      `Existing app route matcher "${ours.matcher}" will be replaced by "${matcher}".`,
    );
  }

  return {
    action,
    entries,
    noChange: same,
    shadowing,
    // A specific route is placed first, so nothing sits above it; the catch-all deliberately sits
    // below the app's other routes (they are meant to win), so they are not "shadowing" it.
    shadowedBy: [],
    warnings,
  };
}

/** Uninstall: drop the app's routing entry and leave every other entry untouched. */
export function planRemoveRoute(
  current: RoutingEntry[],
  pipelineObjectId: string,
): { entries: RoutingEntry[]; hadRoute: boolean } {
  const entries = current.filter((e) => e.pipelineId !== pipelineObjectId);
  return { entries, hadRoute: entries.length !== current.length };
}

/** The route states the UI shows. `outdated` is a live route whose matcher is no longer the profile's. */
export type RouteStateName =
  "absent" | "disabled" | "shadowed" | "live" | "outdated";

const normalizeMatcher = (m: string) => m.trim().replace(/\s+/g, " ");

/**
 * Like `describeRouteState`, but also compares the live route's matcher with the profile's current
 * one. A route written for an earlier matcher keeps taking that matcher's events until it is
 * rewritten, so a live route with a different matcher is `outdated` (a shadowed one stays shadowed,
 * the more serious problem). `liveMatcher` is what the route takes now.
 */
export function describeRouteStateFor(
  current: RoutingEntry[],
  pipelineObjectId: string,
  matcher: string,
): {
  state: RouteStateName;
  shadowedBy: RoutingEntry[];
  liveMatcher: string | null;
} {
  const base = describeRouteState(current, pipelineObjectId);
  const ours = current.find((e) => e.pipelineId === pipelineObjectId);
  const liveMatcher = ours ? ours.matcher : null;
  if (
    base.state === "live" &&
    liveMatcher !== null &&
    normalizeMatcher(liveMatcher) !== normalizeMatcher(matcher)
  ) {
    return { state: "outdated", shadowedBy: [], liveMatcher };
  }
  return { ...base, liveMatcher };
}

/** Diagnostic for the CURRENT state (before any write): is our entry live and reachable? */
export function describeRouteState(
  current: RoutingEntry[],
  pipelineObjectId: string,
): {
  state: "absent" | "disabled" | "shadowed" | "live";
  shadowedBy: RoutingEntry[];
} {
  const idx = current.findIndex((e) => e.pipelineId === pipelineObjectId);
  if (idx === -1) return { state: "absent", shadowedBy: [] };
  const ours = current[idx];
  if (!ours.enabled) return { state: "disabled", shadowedBy: [] };
  const above = current
    .slice(0, idx)
    .filter((e) => e.enabled && isCatchAll(e.matcher));
  if (above.length > 0) return { state: "shadowed", shadowedBy: above };
  return { state: "live", shadowedBy: [] };
}
