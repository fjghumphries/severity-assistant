/**
 * One profile's share of the two platform budgets, for the Profiles table: whichever of the lookup
 * data (100 KB) and the processors (1,000) is fuller. Compiles the profile's rules, so the number
 * is the one publishing would enforce. Pure.
 */

import {
  type Budget,
  type BudgetLevel,
  lookupBudget,
  processorBudget,
} from "../compiler/budget";
import { compile } from "../compiler/compile";
import type { RoleRegistry } from "../types/registry";
import type { Rule } from "../types/rule";

export type ProfileBudget =
  | { kind: "empty" }
  /** The rules do not compile (invalid, or already over a limit): the Pipeline screen says why. */
  | { kind: "invalid" }
  | {
      kind: "used";
      percent: number;
      /** The fuller budget, so the table can say which one is the limit. */
      binding: "lookup" | "processors";
      level: BudgetLevel;
    };

const RANK: Record<BudgetLevel, number> = { ok: 0, warn: 1, full: 2 };

export function profileBudget(
  rules: Rule[],
  registry: RoleRegistry,
): ProfileBudget {
  if (rules.length === 0) return { kind: "empty" };
  const compiled = compile(rules, registry);
  if (!compiled.ok) return { kind: "invalid" };
  const lookup: Budget = lookupBudget(compiled.stats);
  const procs: Budget = processorBudget(compiled.stats);
  const binding = lookup.percent >= procs.percent ? "lookup" : "processors";
  const worst = RANK[lookup.level] >= RANK[procs.level] ? lookup : procs;
  return {
    kind: "used",
    percent: binding === "lookup" ? lookup.percent : procs.percent,
    binding,
    level: worst.level,
  };
}
