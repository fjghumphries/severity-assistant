/**
 * Threshold bounds: the stored `threshold_bounds` string has one slot per severity, in order
 * Critical (1), Major (2), Minor (3), Warning (4), e.g. "70,,," or "50,20,10,5". A blank slot means
 * that severity is not used. A value at or above a slot's bound gets that severity; the highest
 * matching one wins. Pure, shared by the compiler, validation, descriptions and the editor.
 */

import { SEVERITY_LEVELS, SEVERITY_NAME } from "../severity";

export const BOUND_SLOTS = 4;
export type Bound = number | null;

/** Parses the stored string into four slots; blank or non-numeric slots are null. Always 4 long. */
export function parseBounds(stored: string | null): Bound[] {
  const parts = (stored ?? "").split(",").map((s) => s.trim());
  return Array.from({ length: BOUND_SLOTS }, (_, i) => {
    const part = parts[i] ?? "";
    if (part === "") return null;
    const n = Number(part);
    return Number.isNaN(n) ? null : n;
  });
}

/** True when every slot is filled: the one case where a value below all bounds is Information (5). */
export function allBoundsSet(bounds: Bound[]): boolean {
  return bounds.every((b) => b !== null);
}

/** What is wrong with the stored bounds, or null when they are usable. */
export function boundsProblem(stored: string | null): string | null {
  const raw = (stored ?? "").split(",").map((s) => s.trim());
  if (raw.length > BOUND_SLOTS) return "at most 4 values (Critical to Warning)";
  if (raw.some((b) => b !== "" && Number.isNaN(Number(b))))
    return "values must be numbers";
  const filled = parseBounds(stored).filter((b): b is number => b !== null);
  if (filled.length === 0) return "set at least one value";
  for (let i = 1; i < filled.length; i++) {
    if (!(filled[i] < filled[i - 1]))
      return "values must get strictly lower from Critical down to Warning";
  }
  return null;
}

/** The names of the four levels a threshold can set (Information is "below the lowest value"). */
const NAMES = SEVERITY_LEVELS.slice(0, BOUND_SLOTS).map(
  (l) => SEVERITY_NAME[l],
);

/** "Critical >= 70", or "Critical >= 70, Major >= 50, Minor >= 20, Warning >= 10, else Information". */
export function summarizeBounds(stored: string | null): string {
  const bounds = parseBounds(stored);
  const parts = bounds.flatMap((b, i) =>
    b === null ? [] : [`${NAMES[i]} >= ${b}`],
  );
  if (parts.length === 0) return "unconfigured";
  if (allBoundsSet(bounds)) parts.push("else Information");
  return parts.join(", ");
}

/** The four number inputs while editing, as typed (blank or not). */
export type ThresholdBoundsInput = [string, string, string, string];

export const EMPTY_THRESHOLD_BOUNDS: ThresholdBoundsInput = ["", "", "", ""];

/**
 * Splits the stored string into the four input strings, keeping text as typed. Unlike
 * `parseBounds` it does not turn a non-number into null: the editor must keep showing what the
 * user typed so `boundsProblem` can say what is wrong with it.
 */
export function parseThresholdBoundsInput(
  stored: string | null,
): ThresholdBoundsInput {
  if (!stored) return EMPTY_THRESHOLD_BOUNDS;
  const parts = stored.split(",").map((s) => s.trim());
  return [parts[0] ?? "", parts[1] ?? "", parts[2] ?? "", parts[3] ?? ""];
}

/** Joins the four inputs back into the stored format (docs/03: "50,20,10,5"). */
export function formatThresholdBoundsInput(
  bounds: ThresholdBoundsInput,
): string {
  return bounds.join(",");
}

/** What is wrong with the four inputs (same check as validateRule), or null when usable: at least
 * one value, and the ones filled in strictly lower from Critical down to Warning. Blank slots are fine. */
export function thresholdBoundsProblem(
  bounds: ThresholdBoundsInput,
): string | null {
  return boundsProblem(formatThresholdBoundsInput(bounds));
}
