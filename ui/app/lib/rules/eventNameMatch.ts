/**
 * How a rule's event name is matched. `exact` is a case-sensitive equality (a lookup key for fixed
 * severities). `startsWith` and `contains` are patterns for events whose name carries a variable part
 * such as a host ("CPU Custom Alert detected on tomcat-frontend01 ..."): they compile to a wildcard
 * `matchesValue(event.name, "text*")` / `"*text*"`, which ignores case (verified on a tenant,
 * 2026-12-01). Pure, shared by the compiler, the simulator, Explain and the editor so they cannot
 * disagree about what a rule matches.
 */

import type { Rule } from "../types/rule";

export type EventNameMatch = "exact" | "startsWith" | "contains";

export const EVENT_NAME_MATCHES: EventNameMatch[] = [
  "exact",
  "startsWith",
  "contains",
];

/** The shortest pattern text allowed: one or two characters would match almost every event. */
export const MIN_PATTERN_LENGTH = 3;

export const matchOf = (rule: Pick<Rule, "event_name_match">): EventNameMatch =>
  rule.event_name_match ?? "exact";

export const isPatternMatch = (m: EventNameMatch): boolean => m !== "exact";

/** Does an event name satisfy a rule's target text under that match type? */
export function eventNameMatches(
  match: EventNameMatch,
  text: string,
  eventName: string,
): boolean {
  if (match === "exact") return eventName === text;
  const hay = eventName.toLowerCase();
  const needle = text.toLowerCase();
  return match === "startsWith" ? hay.startsWith(needle) : hay.includes(needle);
}

/** The target as written for people: the name, `name*` or `*name*`. */
export function targetText(match: EventNameMatch, text: string): string {
  return match === "startsWith"
    ? `${text}*`
    : match === "contains"
      ? `*${text}*`
      : text;
}

/** The wildcard form used in the compiled matcher, or null for an exact match. */
export function wildcardOf(match: EventNameMatch, text: string): string | null {
  return match === "exact" ? null : targetText(match, text);
}

/** Stable key for grouping and remembering open rows; unchanged for exact rules. */
export function eventTargetKey(
  rule: Pick<Rule, "event_name" | "event_name_match">,
): string {
  const m = matchOf(rule);
  return m === "exact"
    ? `event:${rule.event_name}`
    : `event:${m}:${rule.event_name}`;
}

export const MATCH_LABEL: Record<EventNameMatch, string> = {
  exact: "Is exactly",
  startsWith: "Starts with",
  contains: "Contains",
};
