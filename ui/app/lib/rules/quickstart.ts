/**
 * Quickstart: from the events a tenant produced recently to a first set of rules in one pass. One
 * row per anomaly detector and per event name (names that share wording are grouped into one
 * "starts with" row), each with how many events it covers and the severity it arrives with, so a
 * severity can be chosen for each. Pure: the wizard only collects choices; `quickstartRules`
 * builds the rules, and the editor's own validation decides whether they can be saved.
 */

import type { DiscoveryRow } from "../types/discovery";
import type { RoleRegistry } from "../types/registry";
import {
  emptyRule,
  generateRuleId,
  isException,
  type Rule,
} from "../types/rule";
import { matchOf, targetText, type EventNameMatch } from "./eventNameMatch";
import { suggestNamePatterns } from "./namePatterns";
import { validateRule } from "../config/validateRule";
import { findDuplicateDefaultTargets } from "../config/validateRule";

export type QuickstartKind = "detector" | "event" | "pattern";

/** Event types Dynatrace Intelligence raises for its own bookkeeping (a problem was updated, someone
 * added an annotation). They are not alerts, so nobody sets a severity on them; hidden by default. */
export const SYSTEM_EVENT_TYPES: ReadonlySet<string> = new Set([
  "PROBLEM_UPDATE",
  "CUSTOM_ANNOTATION",
]);

export const isSystemEvent = (type: string | null | undefined): boolean =>
  type !== null && type !== undefined && SYSTEM_EVENT_TYPES.has(type);

export interface QuickstartOptions {
  /** Include problem updates and annotations. */
  includeSystem?: boolean;
  /** False for a detector that no longer exists or cannot be read: its events are listed by name. */
  detectorKnown?: (id: string) => boolean;
  limit?: number;
}

export interface QuickstartRow {
  key: string;
  kind: QuickstartKind;
  /** The detector's object id, the event name, or the pattern's text. */
  target: string;
  match: EventNameMatch;
  /** What the row is called in the list. */
  label: string;
  /** Events in the window this row covers. */
  events: number;
  /** How many distinct event names it covers (more than one for a pattern or a detector). */
  names: number;
  /** The severity most of them arrive with, or null. */
  arrived: string | null;
  /** A rule for this target already exists in the profile. */
  existing: boolean;
  /** One example event name, to recognise the row by. */
  example: string;
}

const topSeverity = (counts: Map<string, number>): string | null =>
  [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

export function buildQuickstartRows(
  discovery: readonly DiscoveryRow[],
  rules: readonly Rule[],
  detectorName: (id: string) => string,
  opts: QuickstartOptions = {},
): QuickstartRow[] {
  const { includeSystem = false, detectorKnown, limit = 150 } = opts;
  const defaults = rules.filter((r) => !isException(r));
  const hasDetectorRule = (id: string) =>
    defaults.some((r) => r.detector_id === id);
  const hasEventRule = (text: string, match: EventNameMatch) =>
    defaults.some((r) => r.event_name === text && matchOf(r) === match);

  const rows: QuickstartRow[] = [];

  // Events raised by an anomaly detector are covered by one detector row.
  const detectors = new Map<
    string,
    { events: number; names: Set<string>; arrived: Map<string, number> }
  >();
  const plain = new Map<
    string,
    { events: number; arrived: Map<string, number> }
  >();
  for (const r of discovery) {
    if (!includeSystem && isSystemEvent(r["event.type"])) continue;
    const sev = r["event.severity"];
    // A deleted or unreadable detector would give a rule that matches nothing: list its events by name.
    if (r.detector && (detectorKnown ? detectorKnown(r.detector) : true)) {
      const d = detectors.get(r.detector) ?? {
        events: 0,
        names: new Set<string>(),
        arrived: new Map<string, number>(),
      };
      d.events += Number(r.c);
      d.names.add(r["event.name"]);
      if (sev) d.arrived.set(sev, (d.arrived.get(sev) ?? 0) + Number(r.c));
      detectors.set(r.detector, d);
    } else {
      const p = plain.get(r["event.name"]) ?? {
        events: 0,
        arrived: new Map<string, number>(),
      };
      p.events += Number(r.c);
      if (sev) p.arrived.set(sev, (p.arrived.get(sev) ?? 0) + Number(r.c));
      plain.set(r["event.name"], p);
    }
  }
  for (const [id, d] of detectors) {
    rows.push({
      key: `detector:${id}`,
      kind: "detector",
      target: id,
      match: "exact",
      label: detectorName(id),
      events: d.events,
      names: d.names.size,
      arrived: topSeverity(d.arrived),
      existing: hasDetectorRule(id),
      example: [...d.names][0] ?? "",
    });
  }

  // Names without a detector: repeated wording becomes one pattern row, the rest stay as names.
  const entries = [...plain.entries()].map(([eventName, v]) => ({
    eventName,
    count: v.events,
  }));
  const patterns = suggestNamePatterns(entries, { limit: 20 });
  const covered = new Set<string>();
  for (const p of patterns) {
    const members = entries.filter(
      (e) =>
        e.eventName.length > p.prefix.length &&
        e.eventName.startsWith(p.prefix),
    );
    const arrived = new Map<string, number>();
    for (const m of members) {
      covered.add(m.eventName);
      for (const [s, n] of plain.get(m.eventName)?.arrived ?? [])
        arrived.set(s, (arrived.get(s) ?? 0) + n);
    }
    rows.push({
      key: `pattern:${p.prefix}`,
      kind: "pattern",
      target: p.prefix,
      match: "startsWith",
      label: targetText("startsWith", p.prefix),
      events: members.reduce((n, m) => n + m.count, 0),
      names: members.length,
      arrived: topSeverity(arrived),
      existing: hasEventRule(p.prefix, "startsWith"),
      example: members[0]?.eventName ?? "",
    });
  }
  for (const [name, v] of plain) {
    if (covered.has(name)) continue;
    rows.push({
      key: `event:${name}`,
      kind: "event",
      target: name,
      match: "exact",
      label: name,
      events: v.events,
      names: 1,
      arrived: topSeverity(v.arrived),
      existing: hasEventRule(name, "exact"),
      example: name,
    });
  }
  return rows.sort((a, b) => b.events - a.events).slice(0, limit);
}

/** A choice per row key: a severity "1" to "5", "same" (the one it arrives with), or absent = skip. */
export type QuickstartChoices = Record<string, string>;

export interface QuickstartResult {
  rules: Rule[];
  issues: string[];
}

/** The rules the choices would create. Rows that already have a rule are never created again. */
export function quickstartRules(
  rows: readonly QuickstartRow[],
  choices: QuickstartChoices,
  existing: readonly Rule[],
  registry: RoleRegistry,
  detectorName: (id: string) => string,
  userEmail: string,
  now: Date,
): QuickstartResult {
  const created: Rule[] = [];
  const issues: string[] = [];
  for (const row of rows) {
    const choice = choices[row.key];
    if (!choice || row.existing) continue;
    const severity = choice === "same" ? row.arrived : choice;
    if (!severity || !/^[1-5]$/.test(severity)) {
      issues.push(`${row.label}: no severity to use (it arrives without one).`);
      continue;
    }
    const base = emptyRule();
    created.push({
      ...base,
      rule_id: generateRuleId(),
      name:
        row.kind === "detector"
          ? `Detector: ${detectorName(row.target)}`
          : row.label,
      rule_type: "keyed",
      event_name: row.kind === "detector" ? null : row.target,
      event_name_match:
        row.kind === "detector" || row.match === "exact" ? null : row.match,
      detector_id: row.kind === "detector" ? row.target : null,
      severity,
      order: null,
      updated_at: now.toISOString(),
      updated_by: userEmail,
    });
  }
  const all = [...existing, ...created];
  for (const r of created)
    issues.push(...validateRule(r, registry).map((i) => i.message));
  issues.push(...findDuplicateDefaultTargets(all).map((i) => i.message));
  return { rules: created, issues };
}
