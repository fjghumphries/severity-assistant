/**
 * The values to offer for each label in "Explain this event", so nobody has to type them: those seen
 * on recent events (for the chosen event when there is one, since those are the ones that can
 * occur together), plus any value an existing rule already uses for that label. Pure.
 */

import { columnOfRole, slotColumns } from "../queries/discoveryColumns";
import type { DiscoveryRow, RoleColumn } from "../types/discovery";
import type { RoleRegistry } from "../types/registry";
import { getConditions, type Rule } from "../types/rule";

export interface ValueOption {
  value: string;
  /** Events carrying it in the window; 0 when it only comes from a rule. */
  count: number;
}

/**
 * The discovery column behind each label, or undefined when the live data does not carry it.
 * Built once per registry: callers look up per role (and per row), and the column list does not change.
 */
export function roleColumns(
  registry: RoleRegistry,
): (role: string) => RoleColumn | undefined {
  // Rows here come from the Validate query, whose columns are the four fixed ones; a label with
  // no column among them has no values to offer (never an empty column, which reads as "not set").
  const defs = slotColumns(registry);
  return (role) => columnOfRole(defs, role);
}

export function labelValueOptions(
  rows: DiscoveryRow[],
  rules: Rule[],
  registry: RoleRegistry,
  roles: string[],
  eventName: string | null,
): Record<string, ValueOption[]> {
  const out: Record<string, ValueOption[]> = {};
  const forEvent =
    eventName === null
      ? rows
      : rows.filter((r) => r["event.name"] === eventName);
  // Nothing seen for this event (a rare one): fall back to every event rather than offer nothing.
  const source = forEvent.length > 0 ? forEvent : rows;

  const columnOf = roleColumns(registry);
  for (const role of roles) {
    const counts = new Map<string, number>();
    const column = columnOf(role);
    if (column) {
      for (const r of source) {
        const v = r[column];
        if (v === null || v === undefined || v === "") continue;
        counts.set(v, (counts.get(v) ?? 0) + Number(r.c));
      }
    }
    for (const rule of rules) {
      for (const c of getConditions(rule)) {
        if (c.role === role && c.value) {
          if (!counts.has(c.value)) counts.set(c.value, 0);
        }
      }
    }
    out[role] = [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  }
  return out;
}
