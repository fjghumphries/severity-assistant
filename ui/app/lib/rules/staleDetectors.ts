/**
 * Rules keyed on an anomaly detector keep the detector's settings object id. When the detector is
 * deleted, or re-created under a new id, the rule silently matches nothing. These helpers tell
 * "the detector is gone" apart from "the list of detectors could not be read" (for example a policy
 * without the read grant): in the second case nothing is marked, because it would be a false alarm.
 * Pure.
 */

import type { Rule } from "../types/rule";

export interface DetectorRef {
  objectId: string;
  name: string;
  /** False when the detector is switched off; null or absent when unknown. */
  enabled?: boolean | null;
}

export type DetectorStatus = "found" | "missing" | "unknown";

/** The detector list, or the same list indexed by id (`indexDetectors`) for per-row lookups. */
export type DetectorSource =
  readonly DetectorRef[] | ReadonlyMap<string, DetectorRef>;

export function indexDetectors<T extends DetectorRef>(
  detectors: readonly T[],
): Map<string, T> {
  const index = new Map<string, T>();
  // First one wins on a repeated id, as `find` would.
  for (const d of detectors)
    if (!index.has(d.objectId)) index.set(d.objectId, d);
  return index;
}

/** First entry for an id, like `find`, whichever form the list is in. */
function lookup(
  detectors: DetectorSource,
  id: string,
): DetectorRef | undefined {
  return "get" in detectors
    ? detectors.get(id)
    : detectors.find((d) => d.objectId === id);
}

/** `readable` is false while the list is loading or when reading it failed. */
export function detectorStatus(
  id: string,
  detectors: DetectorSource,
  readable: boolean,
): DetectorStatus {
  if (!readable) return "unknown";
  return lookup(detectors, id) ? "found" : "missing";
}

export const DETECTOR_NOT_FOUND = "(detector not found)";
export const DETECTOR_UNKNOWN = "(detector name unavailable)";

/** The name to show for a detector id: its name, or a plain marker, never the raw id. */
export function detectorDisplayName(
  id: string,
  detectors: DetectorSource,
  readable: boolean,
): string {
  const found = lookup(detectors, id);
  if (found) return found.name;
  return readable ? DETECTOR_NOT_FOUND : DETECTOR_UNKNOWN;
}

/** Enabled rules whose detector no longer exists: they match nothing until retargeted or deleted. */
export function staleDetectorRules(
  rules: readonly Rule[],
  detectors: readonly DetectorRef[],
  readable: boolean,
): Rule[] {
  if (!readable) return [];
  const index = indexDetectors(detectors);
  return rules.filter(
    (r) =>
      r.enabled &&
      r.detector_id !== null &&
      detectorStatus(r.detector_id, index, readable) === "missing",
  );
}

/** True only when the detector was read and is switched off. Unknown or missing is not "disabled". */
export function detectorIsDisabled(
  id: string,
  detectors: DetectorSource,
  readable: boolean,
): boolean {
  if (!readable) return false;
  return lookup(detectors, id)?.enabled === false;
}

/**
 * Enabled rules whose detector exists but is switched off: the detector raises no events, so the
 * rule has nothing to act on. Never returns a rule when the detectors could not be read or the
 * detector is missing (that is `staleDetectorRules`'s case, not this one).
 */
export function disabledDetectorRules(
  rules: readonly Rule[],
  detectors: readonly DetectorRef[],
  readable: boolean,
): Rule[] {
  if (!readable) return [];
  const index = indexDetectors(detectors);
  return rules.filter(
    (r) =>
      r.enabled &&
      r.detector_id !== null &&
      detectorIsDisabled(r.detector_id, index, readable),
  );
}
