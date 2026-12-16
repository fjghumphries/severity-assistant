/**
 * The Off / Live switch of a profile: Live is "the route is enabled", Off is "it is not". Decides
 * what the switch shows and what it may do from facts read from the tenant, so the state is the
 * tenant's and never an optimistic guess. Pure.
 */

import type { RouteStateName } from "./routing";

export interface RouteSwitchInput {
  /** The route's state as read from the tenant, or null while it has not been read. */
  route: RouteStateName | null;
  /** The profile's pipeline exists in the tenant. */
  deployed: boolean;
  /** The deployed pipeline matches the current rules (live events would not use a stale one). */
  upToDate: boolean;
  /** The user may change routing. */
  writable: boolean;
}

export interface RouteSwitchState {
  /** What the switch shows. */
  live: boolean;
  canTurnLive: boolean;
  canTurnOff: boolean;
  /** Why the switch cannot be used, in plain words; null when it can (or when it is Live). */
  reason: string | null;
}

/** An enabled route counts as Live even when it is shadowed or out of date: it is on, and what is
 * wrong with it is shown elsewhere. */
const IS_ON: RouteStateName[] = ["live", "outdated", "shadowed"];

export function routeSwitchState(input: RouteSwitchInput): RouteSwitchState {
  const { route, deployed, upToDate, writable } = input;
  if (route === null)
    return {
      live: false,
      canTurnLive: false,
      canTurnOff: false,
      reason: "Reading the route...",
    };
  const live = IS_ON.includes(route);
  if (!writable)
    return {
      live,
      canTurnLive: false,
      canTurnOff: false,
      reason: "Your user cannot change routing",
    };
  if (live) return { live, canTurnLive: false, canTurnOff: true, reason: null };
  if (!deployed)
    return {
      live,
      canTurnLive: false,
      canTurnOff: false,
      reason: "Publish the pipeline first",
    };
  if (!upToDate)
    return {
      live,
      canTurnLive: false,
      canTurnOff: false,
      reason:
        "Publish the pipeline first: it does not match your current rules",
    };
  return { live, canTurnLive: true, canTurnOff: false, reason: null };
}
