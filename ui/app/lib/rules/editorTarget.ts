/**
 * What the rule editor opens on: which target type (event name or anomaly detector) and which
 * target, and whether the target is fixed because the editor was opened from a row ("+ Exception"
 * on that event or detector). Pure, so the rule that "a detector row opens on its detector" is
 * tested instead of living in component state.
 */

import { isException, type Rule } from "../types/rule";
import type { MatchMode, RuleKind } from "./candidate";
import { matchOf, type EventNameMatch } from "./eventNameMatch";

export interface EditorTargetRequest {
  /** The rule being edited, or null to add. */
  editing: Rule | null;
  /** Pre-fills a new rule, e.g. "add an exception to this event or detector". */
  target?: {
    eventName?: string;
    eventNameMatch?: EventNameMatch;
    detectorId?: string;
  };
}

export interface InitialTarget {
  matchMode: MatchMode;
  eventName: string;
  eventNameMatch: EventNameMatch;
  detectorId: string | null;
  /** The target came from a row: show it as a fixed line, not a picker. */
  fixed: boolean;
}

/**
 * Where a blank "add" starts when it was not opened from a row: the type of the most recently
 * changed rule of the same kind, so a user who is adding detector rules is not sent back to event
 * names each time. Event name when there is nothing to go on.
 */
export function lastUsedMatchMode(rules: Rule[], kind: RuleKind): MatchMode {
  let latest: Rule | null = null;
  for (const r of rules) {
    if (isException(r) !== (kind === "exception")) continue;
    if (r.detector_id === null && r.event_name === null) continue;
    if (latest === null || r.updated_at > latest.updated_at) latest = r;
  }
  return latest !== null && latest.detector_id !== null ? "detector" : "event";
}

export function initialTarget(
  request: EditorTargetRequest,
  rules: Rule[],
  kind: RuleKind,
): InitialTarget {
  const { editing, target } = request;
  if (editing) {
    return {
      matchMode: editing.detector_id !== null ? "detector" : "event",
      eventName: editing.event_name ?? "",
      eventNameMatch: matchOf(editing),
      detectorId: editing.detector_id,
      fixed: false,
    };
  }
  if (target?.detectorId) {
    return {
      matchMode: "detector",
      eventName: "",
      eventNameMatch: "exact",
      detectorId: target.detectorId,
      fixed: true,
    };
  }
  const fromEvent = (target?.eventName ?? "") !== "";
  return {
    matchMode: fromEvent ? "event" : lastUsedMatchMode(rules, kind),
    eventName: target?.eventName ?? "",
    eventNameMatch: matchOf({
      event_name_match: target?.eventNameMatch ?? null,
    }),
    detectorId: null,
    fixed: fromEvent,
  };
}
