/**
 * Fleet view helpers: filtering the profile list and a flat, cross-profile list of rules, for an
 * admin who manages many profiles. Pure -- no SDK or React imports -- so the filtering is tested
 * without a tenant.
 */

import type { ProfileRules } from "../config/labelImpact";
import { isAllEvents } from "../config/matcherPresets";
import {
  isLastAppRoute,
  type RouteStateName,
  type RoutingEntry,
} from "../deploy/routing";
import { roleLabel, type RoleRegistry } from "../types/registry";
import { getConditions, isException, type Rule } from "../types/rule";

/* ----------------------------- profiles ----------------------------- */

export type ProfileStatusKey =
  | "loading"
  | "no-access"
  | "not-deployed"
  | "deployed"
  | "live"
  | "outdated"
  | "changes-pending"
  | "shadowed"
  | "not-routed";

export const PROFILE_STATUS_LABEL: Record<ProfileStatusKey, string> = {
  loading: "Checking...",
  "no-access": "No access",
  "not-deployed": "Not deployed",
  deployed: "Deployed",
  live: "Live",
  outdated: "Route out of date",
  "changes-pending": "Changes not deployed",
  shadowed: "Shadowed",
  "not-routed": "Deployed, not routed",
};

const ROUTE_STATUS: Record<RouteStateName, ProfileStatusKey> = {
  live: "live",
  outdated: "outdated",
  shadowed: "shadowed",
  disabled: "not-routed",
  absent: "not-routed",
};

/**
 * Where one profile stands, from what is known about it. `deployed` is null while the tenant has not
 * been read yet; `route` is null when the pipeline exists but the routing could not be read.
 * Deployed and routed, but the rules changed since: say so, because the route state alone would
 * report all is well.
 */
export function profileStatusKey(input: {
  cannotRead: boolean;
  deployed: boolean | null;
  route: RouteStateName | null;
  pending: boolean;
}): ProfileStatusKey {
  if (input.cannotRead) return "no-access";
  if (input.deployed === null) return "loading";
  if (!input.deployed) return "not-deployed";
  if (input.route === null) return "deployed";
  if (input.pending && (input.route === "live" || input.route === "disabled"))
    return "changes-pending";
  return ROUTE_STATUS[input.route];
}

/** The saved catch-all's route has another app route below it (it must be last). False for any other
 * profile, while the tenant has not been read, or when the profile has no deployed pipeline. */
export function catchAllNotLast(input: {
  profileId: string;
  pipelineCustomId: string;
  savedCatchAll: string | null;
  /** customId -> objectId of deployed pipelines; null when unreadable. */
  pipelines: Map<string, string> | null;
  routing: RoutingEntry[] | null;
}): boolean {
  if (input.savedCatchAll !== input.profileId || !input.routing) return false;
  const objectId = input.pipelines?.get(input.pipelineCustomId);
  return objectId ? !isLastAppRoute(input.routing, objectId) : false;
}

export type MatcherBreadth = "every" | "narrow" | "unset";

export function matcherBreadth(matcher: string): MatcherBreadth {
  const m = matcher.trim();
  if (m === "") return "unset";
  return isAllEvents(m) ? "every" : "narrow";
}

/** What the profile filters need to know about one profile. */
export interface ProfileFacts {
  name: string;
  matcher: string;
  status: ProfileStatusKey;
  /** Stored rules, or null while they are still being read (or could not be). */
  ruleCount: number | null;
  /** True for the one profile that takes every event no other profile takes. */
  catchAll?: boolean;
  /** True when this is the catch-all and another app route sits below its route. */
  catchAllNotLast?: boolean;
}

export interface ProfileFilters {
  query: string;
  statuses: string[];
  breadth: string[];
  /** "empty" and/or "has-rules". */
  contents: string[];
}

export const NO_PROFILE_FILTERS: ProfileFilters = {
  query: "",
  statuses: [],
  breadth: [],
  contents: [],
};

const has = (selected: string[], value: string): boolean =>
  selected.length === 0 || selected.includes(value);

export function filterProfiles<T extends ProfileFacts>(
  rows: T[],
  f: ProfileFilters,
): T[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (
      q !== "" &&
      !r.name.toLowerCase().includes(q) &&
      !r.matcher.toLowerCase().includes(q)
    )
      return false;
    if (!has(f.statuses, r.status)) return false;
    if (!has(f.breadth, matcherBreadth(r.matcher))) return false;
    if (f.contents.length > 0) {
      // While the count is unknown a row cannot be judged, so it stays visible.
      if (r.ruleCount !== null) {
        const kind = r.ruleCount === 0 ? "empty" : "has-rules";
        if (!f.contents.includes(kind)) return false;
      }
    }
    return true;
  });
}

export function hasProfileFilters(f: ProfileFilters): boolean {
  return (
    f.query.trim() !== "" ||
    f.statuses.length > 0 ||
    f.breadth.length > 0 ||
    f.contents.length > 0
  );
}

/* ------------------------------ rules ------------------------------- */

export type RuleKind = "rule" | "exception";
export type TargetKind = "event" | "detector" | "any";

export const BY_VALUE = "by-value";

/** One rule, flattened with the profile it belongs to. */
export interface RuleRow {
  /** Unique across profiles: rule ids are only unique within one. */
  key: string;
  profileId: string;
  profileName: string;
  rule: Rule;
  kind: RuleKind;
  targetKind: TargetKind;
  target: string;
  /** "Tier = Production, Stage = Prod", or "" for a rule (no conditions). */
  conditions: string;
  /** "1".."5" for a fixed severity, or `BY_VALUE`. */
  severity: string;
  /** Each condition as `role=value`, for the label-value filter. */
  labelKeys: string[];
}

const valueText = (v: string | null): string =>
  v === "" || v === null ? "(not set)" : v;

export function flattenRules(
  all: ProfileRules[],
  registry: RoleRegistry,
  detectorName: (id: string) => string,
): RuleRow[] {
  const rows: RuleRow[] = [];
  for (const p of all) {
    for (const rule of p.rules) {
      const conds = getConditions(rule).filter((c) => c.role !== null);
      const targetKind: TargetKind =
        rule.detector_id !== null
          ? "detector"
          : rule.event_name !== null
            ? "event"
            : "any";
      rows.push({
        key: `${p.profileId}:${rule.rule_id}`,
        profileId: p.profileId,
        profileName: p.profileName,
        rule,
        kind: isException(rule) ? "exception" : "rule",
        targetKind,
        target:
          targetKind === "detector"
            ? `Detector: ${detectorName(rule.detector_id as string)}`
            : targetKind === "event"
              ? (rule.event_name as string)
              : "(any event)",
        conditions: conds
          .map(
            (c) =>
              `${roleLabel(registry, c.role as string)} = ${valueText(c.value)}`,
          )
          .join(", "),
        severity:
          rule.rule_type === "threshold" ? BY_VALUE : (rule.severity ?? ""),
        labelKeys: conds.map((c) => `${c.role}=${c.value ?? ""}`),
      });
    }
  }
  // Same profile together, then by target; within a target the rule first, then exceptions in the
  // order they are evaluated.
  return rows.sort(
    (a, b) =>
      a.profileName.localeCompare(b.profileName) ||
      a.target.localeCompare(b.target) ||
      (a.kind === b.kind ? 0 : a.kind === "rule" ? -1 : 1) ||
      (a.rule.order ?? 0) - (b.rule.order ?? 0),
  );
}

export interface RuleFilters {
  query: string;
  profiles: string[];
  kinds: string[];
  targets: string[];
  severities: string[];
  /** `role=value` keys; a rule matches when it has at least one of them. */
  labelValues: string[];
  /** "on" and/or "off". */
  states: string[];
}

export const NO_RULE_FILTERS: RuleFilters = {
  query: "",
  profiles: [],
  kinds: [],
  targets: [],
  severities: [],
  labelValues: [],
  states: [],
};

export function hasRuleFilters(f: RuleFilters): boolean {
  return (
    f.query.trim() !== "" ||
    f.profiles.length > 0 ||
    f.kinds.length > 0 ||
    f.targets.length > 0 ||
    f.severities.length > 0 ||
    f.labelValues.length > 0 ||
    f.states.length > 0
  );
}

export function filterRuleRows(rows: RuleRow[], f: RuleFilters): RuleRow[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (
      q !== "" &&
      !`${r.profileName} ${r.target} ${r.conditions} ${r.rule.name}`
        .toLowerCase()
        .includes(q)
    )
      return false;
    if (!has(f.profiles, r.profileId)) return false;
    if (!has(f.kinds, r.kind)) return false;
    if (!has(f.targets, r.targetKind)) return false;
    if (!has(f.severities, r.severity)) return false;
    if (!has(f.states, r.rule.enabled ? "on" : "off")) return false;
    if (
      f.labelValues.length > 0 &&
      !r.labelKeys.some((k) => f.labelValues.includes(k))
    )
      return false;
    return true;
  });
}

export interface LabelValueOption {
  /** `role=value`. */
  key: string;
  label: string;
  count: number;
}

/** The label values that rules actually use, so the filter offers only values that exist. */
export function labelValueOptions(
  rows: RuleRow[],
  registry: RoleRegistry,
): LabelValueOption[] {
  const counts = new Map<string, number>();
  for (const r of rows)
    for (const k of new Set(r.labelKeys))
      counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => {
      const i = key.indexOf("=");
      const role = key.slice(0, i);
      return {
        key,
        count,
        label: `${roleLabel(registry, role)} = ${valueText(key.slice(i + 1))}`,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

/* ------------------------------- KPIs -------------------------------- */

export interface ProfileKpis {
  profiles: number;
  live: number;
  /** Not deployed, route out of date, or shadowed: something an admin has to act on. */
  attention: number;
  /** Profiles known to have no rules (still-unknown counts are not included). */
  empty: number;
}

const ATTENTION: ProfileStatusKey[] = [
  "not-deployed",
  "outdated",
  "changes-pending",
  "shadowed",
];

/** Something an admin has to act on. A profile with no rules that was never deployed is just empty:
 * there is nothing to publish yet, so it is not flagged. */
export function needsAttention(
  r: Pick<ProfileFacts, "status" | "ruleCount"> &
    Partial<Pick<ProfileFacts, "catchAllNotLast">>,
): boolean {
  if (r.catchAllNotLast) return true;
  if (r.status === "not-deployed" && r.ruleCount === 0) return false;
  if (r.status === "live" && r.ruleCount === 0) return true;
  return ATTENTION.includes(r.status);
}

export function profileKpis(
  rows: Pick<ProfileFacts, "status" | "ruleCount" | "catchAllNotLast">[],
): ProfileKpis {
  return {
    profiles: rows.length,
    live: rows.filter((r) => r.status === "live").length,
    attention: rows.filter(needsAttention).length,
    empty: rows.filter((r) => r.ruleCount === 0).length,
  };
}

export interface RuleKpis {
  rules: number;
  exceptions: number;
  /** Profiles with at least one rule. */
  profilesWithRules: number;
  off: number;
  byValue: number;
}

export function ruleKpis(rows: RuleRow[]): RuleKpis {
  return {
    rules: rows.filter((r) => r.kind === "rule").length,
    exceptions: rows.filter((r) => r.kind === "exception").length,
    profilesWithRules: new Set(rows.map((r) => r.profileId)).size,
    off: rows.filter((r) => !r.rule.enabled).length,
    byValue: rows.filter((r) => r.severity === BY_VALUE).length,
  };
}

/* ---------------------------- quick tabs ----------------------------- */

export type ProfileTab = "all" | "attention" | "live" | "empty";

export function inProfileTab(r: ProfileFacts, tab: ProfileTab): boolean {
  switch (tab) {
    case "all":
      return true;
    case "attention":
      return needsAttention(r);
    case "live":
      return r.status === "live";
    case "empty":
      return r.ruleCount === 0;
  }
}

export function profileTabCounts(
  rows: ProfileFacts[],
): Record<ProfileTab, number> {
  const tabs: ProfileTab[] = ["all", "attention", "live", "empty"];
  return Object.fromEntries(
    tabs.map((t) => [t, rows.filter((r) => inProfileTab(r, t)).length]),
  ) as Record<ProfileTab, number>;
}

export type IssueTone = "critical" | "warning" | "neutral";

/** The one thing most worth an admin's attention about a profile, in plain words; null if fine. */
export function profileIssue(
  r: ProfileFacts,
): { text: string; tone: IssueTone } | null {
  if (matcherBreadth(r.matcher) === "unset")
    return { text: "Route matcher is not set", tone: "critical" };
  if (r.status === "no-access")
    return {
      text: "Your user cannot read the pipelines, so the state is unknown",
      tone: "warning",
    };
  if (r.status === "shadowed")
    return {
      text: "Another route above it takes its events",
      tone: "critical",
    };
  if (r.catchAllNotLast)
    return {
      text: "Catch-all route is not last: move it to last on Pipeline",
      tone: "warning",
    };
  if (r.status === "not-deployed" && r.ruleCount !== 0)
    return { text: "Not deployed: no severities are applied", tone: "warning" };
  if (r.status === "changes-pending")
    return {
      text: "Rules changed since it was deployed: publish on Pipeline",
      tone: "warning",
    };
  if (r.status === "outdated")
    return {
      text: "Route is out of date: update it on Pipeline",
      tone: "warning",
    };
  // A live route with nothing to apply: the profile takes events and changes none of them (the
  // fallback, if one is set, is all it writes).
  if (r.status === "live" && r.ruleCount === 0)
    return {
      text: "Route is live but there are no rules: it takes events and only applies the fallback",
      tone: "warning",
    };
  if (r.ruleCount === 0) return { text: "No rules yet", tone: "neutral" };
  if (matcherBreadth(r.matcher) === "every" && !r.catchAll)
    return {
      text: "Takes every event: other routes stop receiving them",
      tone: "warning",
    };
  if (r.status === "not-routed")
    return {
      text: "Deployed but not routed: it takes no events",
      tone: "neutral",
    };
  return null;
}

export type RuleTab = "all" | "rule" | "exception" | "off" | "by-value";

export function inRuleTab(r: RuleRow, tab: RuleTab): boolean {
  switch (tab) {
    case "all":
      return true;
    case "rule":
      return r.kind === "rule";
    case "exception":
      return r.kind === "exception";
    case "off":
      return !r.rule.enabled;
    case "by-value":
      return r.severity === BY_VALUE;
  }
}

export function ruleTabCounts(rows: RuleRow[]): Record<RuleTab, number> {
  const tabs: RuleTab[] = ["all", "rule", "exception", "off", "by-value"];
  return Object.fromEntries(
    tabs.map((t) => [t, rows.filter((r) => inRuleTab(r, t)).length]),
  ) as Record<RuleTab, number>;
}

/** Rows whose name contains the text, ignoring case and surrounding spaces; everything when empty. */
export function filterByProfileName<T extends { name: string }>(
  rows: T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  return q === "" ? rows : rows.filter((r) => r.name.toLowerCase().includes(q));
}
