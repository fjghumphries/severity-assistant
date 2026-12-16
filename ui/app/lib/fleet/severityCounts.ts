/**
 * How many rules sit at each severity, for the overview bars. A threshold rule reads its severity
 * from the event text, so it has none of its own and is counted as "by value". Pure.
 */

import type { Rule } from "../types/rule";

export const SEVERITY_LEVELS = ["1", "2", "3", "4", "5"] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

export interface SeverityCounts {
  bySeverity: Record<SeverityLevel, number>;
  /** Rules whose severity is read from the event text (threshold rules). */
  byValue: number;
  total: number;
}

export function severityCounts(rules: Rule[]): SeverityCounts {
  const bySeverity: Record<SeverityLevel, number> = {
    "1": 0,
    "2": 0,
    "3": 0,
    "4": 0,
    "5": 0,
  };
  let byValue = 0;
  for (const r of rules) {
    const s = r.severity as SeverityLevel | null;
    if (s !== null && s in bySeverity) bySeverity[s] += 1;
    else byValue += 1;
  }
  return { bySeverity, byValue, total: rules.length };
}
