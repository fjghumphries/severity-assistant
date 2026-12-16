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

/** `readable` is false while the list is loading or when reading it failed. */
export function detectorStatus(
  id: string,
  detectors: readonly DetectorRef[],
  readable: boolean,
): DetectorStatus {
  if (!readable) return "unknown";
  return detectors.some((d) => d.objectId === id) ? "found" : "missing";
}

export const DETECTOR_NOT_FOUND = "(detector not found)";
export const DETECTOR_UNKNOWN = "(detector name unavailable)";

/** The name to show for a detector id: its name, or a plain marker, never the raw id. */
export function detectorDisplayName(
  id: string,
  detectors: readonly DetectorRef[],
  readable: boolean,
): string {
  const found = detectors.find((d) => d.objectId === id);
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
  return rules.filter(
    (r) =>
      r.enabled &&
      r.detector_id !== null &&
      detectorStatus(r.detector_id, detectors, readable) === "missing",
  );
}

/** True only when the detector was read and is switched off. Unknown or missing is not "disabled". */
export function detectorIsDisabled(
  id: string,
  detectors: readonly DetectorRef[],
  readable: boolean,
): boolean {
  if (!readable) return false;
  return detectors.find((d) => d.objectId === id)?.enabled === false;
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
  return rules.filter(
    (r) =>
      r.enabled &&
      r.detector_id !== null &&
      detectorIsDisabled(r.detector_id, detectors, readable),
  );
}
