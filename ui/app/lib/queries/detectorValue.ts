/**
 * Reading an anomaly detector's settings value (`builtin:davis.anomaly-detectors`). Kept apart from
 * the hook so it is testable without the SDK.
 */

/** The `enabled` flag of a detector's settings value, or null when it is absent or not a boolean. */
export function enabledOf(value: unknown): boolean | null {
  if (typeof value !== "object" || value === null) return null;
  const enabled = (value as { enabled?: unknown }).enabled;
  return typeof enabled === "boolean" ? enabled : null;
}
