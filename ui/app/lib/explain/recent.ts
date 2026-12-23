/**
 * "Explain" for the events the tenant actually produced: every distinct event seen recently (its
 * name, anomaly detector and label values) with the severity the current rules would give it and
 * what decides that. A by-value rule reads a number from the event text, which discovery does not
 * have, so those events are marked rather than guessed. Pure; reuses `explain`.
 */

import type { DiscoveryRow } from "../types/discovery";
import { usableRoles, type RoleRegistry } from "../types/registry";
import type { Rule } from "../types/rule";
import { explain, type ExplainSource } from "./explain";
import { roleColumns } from "./values";

export interface RecentOutcome {
  key: string;
  eventName: string;
  detectorId: string | null;
  /** Label values that are set, as "Business Unit = bu1, Tier = gold". */
  labels: string;
  count: number;
  /** The severity most of these events arrived with, or null when none. */
  arrived: string | null;
  /** What the rules give them, or null when the event keeps what it arrived with. */
  severity: string | null;
  source: ExplainSource;
  /** A by-value rule fits this event: the real severity depends on its text. */
  byValue: boolean;
  /** One short phrase naming what decides it. */
  why: string;
}

export function explainRecentEvents(
  rows: readonly DiscoveryRow[],
  rules: Rule[],
  registry: RoleRegistry,
  limit = 60,
): RecentOutcome[] {
  const usable = usableRoles(registry.roles);
  const columnOf = roleColumns(registry);
  const usableColumns = usable.map((r) => ({
    role: r.role,
    column: columnOf(r.role),
  }));
  const groups = new Map<
    string,
    {
      name: string;
      detector: string | null;
      labels: Record<string, string>;
      count: number;
      arrivedCounts: Map<string, number>;
    }
  >();
  for (const row of rows) {
    const labels: Record<string, string> = {};
    for (const { role, column } of usableColumns) {
      labels[role] = (column ? row[column] : "") ?? "";
    }
    const detector = row.detector ? row.detector : null;
    const key = [
      row["event.name"],
      detector ?? "",
      ...usable.map((r) => labels[r.role]),
    ].join("\u0001");
    const g = groups.get(key) ?? {
      name: row["event.name"],
      detector,
      labels,
      count: 0,
      arrivedCounts: new Map<string, number>(),
    };
    g.count += Number(row.c);
    const sev = row["event.severity"];
    if (sev)
      g.arrivedCounts.set(sev, (g.arrivedCounts.get(sev) ?? 0) + Number(row.c));
    groups.set(key, g);
  }

  const out: RecentOutcome[] = [];
  for (const [key, g] of groups) {
    const result = explain(rules, registry, {
      eventName: g.name,
      detectorId: g.detector,
      labels: g.labels,
    });
    const arrived =
      [...g.arrivedCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ??
      null;
    const labelText = usable
      .filter((r) => g.labels[r.role] !== "")
      .map((r) => `${r.label} = ${g.labels[r.role]}`)
      .join(", ");
    const byValue = result.undecided.length > 0;
    out.push({
      key,
      eventName: g.name,
      detectorId: g.detector,
      labels: labelText,
      count: g.count,
      arrived,
      severity: result.severity,
      source: result.source,
      byValue,
      why:
        result.source === "exception"
          ? `Exception "${result.winner?.name}"`
          : result.source === "default"
            ? `Rule "${result.winner?.name}"`
            : byValue
              ? "A by-value rule applies"
              : result.severity === null
                ? "No rule matches"
                : "Fallback for events with no rule",
    });
  }
  return out.sort((a, b) => b.count - a.count).slice(0, limit);
}
