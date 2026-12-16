/**
 * How much of a pipeline's two platform budgets a profile uses: the 100 KB of inline-lookup data
 * (shared by every fixed-severity rule) and the 1,000 processors (one per exception, threshold
 * rule and name pattern). Pure: it only reads the stats `compile` already produced, so the numbers
 * on screen are the ones `validate.ts` enforces.
 */

import type { CompileStats } from "./types";
import {
  MAX_LOOKUP_BYTES,
  MAX_PROCESSORS,
  WARN_LOOKUP_BYTES,
  WARN_PROCESSORS,
} from "./validate";

export type BudgetLevel = "ok" | "warn" | "full";

/** Past this share of the lookup budget the screen starts suggesting ways to save room. */
export const ADVICE_FROM_PERCENT = 60;

export interface Budget {
  used: number;
  limit: number;
  /** Whole percent of the limit used, capped display value is the caller's business. */
  percent: number;
  level: BudgetLevel;
}

export interface LookupBudget extends Budget {
  entries: number;
  /** Bytes one rule takes on average at present; null with no rules. */
  averageBytes: number | null;
  /** How many more rules of the average size fit; null with no rules. */
  roomForMore: number | null;
  /** True once the screen should suggest ways to save room. */
  showAdvice: boolean;
  /** The keys that take the most room, longest first. */
  costliest: CompileStats["longestLookupKeys"];
}

function levelOf(used: number, warn: number, limit: number): BudgetLevel {
  if (used > limit) return "full";
  return used > warn ? "warn" : "ok";
}

export function lookupBudget(stats: CompileStats): LookupBudget {
  const used = stats.defaultLookupBytes;
  const entries = stats.lookupEntryCount;
  const averageBytes = entries > 0 ? used / entries : null;
  const remaining = Math.max(0, MAX_LOOKUP_BYTES - used);
  const percent = Math.round((used / MAX_LOOKUP_BYTES) * 100);
  return {
    used,
    limit: MAX_LOOKUP_BYTES,
    percent,
    level: levelOf(used, WARN_LOOKUP_BYTES, MAX_LOOKUP_BYTES),
    entries,
    averageBytes,
    roomForMore:
      averageBytes !== null && averageBytes > 0
        ? Math.floor(remaining / averageBytes)
        : null,
    showAdvice: percent >= ADVICE_FROM_PERCENT,
    costliest: stats.longestLookupKeys,
  };
}

export function processorBudget(stats: CompileStats): Budget {
  const used = stats.processorCount;
  return {
    used,
    limit: MAX_PROCESSORS,
    percent: Math.round((used / MAX_PROCESSORS) * 100),
    level: levelOf(used, WARN_PROCESSORS, MAX_PROCESSORS),
  };
}
