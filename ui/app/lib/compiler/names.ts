/**
 * Every name the compiler gives to something it generates, in one place: the processor ids the app
 * owns, the scratch fields its DQL passes between processors, and the product name written into
 * descriptions, display names and route descriptions. The deploy planner and the plain-language
 * summary read the same names back, so a change here cannot leave them looking for the old one.
 * Pure: no SDK, no UI.
 */

/** The product name as it appears in generated pipeline names, descriptions and route descriptions. */
export const APP_NAME = "Severity Assistant";

/** Processors whose id starts with this belong to the app and are replaced on every deploy (D11). */
export const OWNED_PREFIX = "sevassist_";

/** The id prefix of each processor family that carries a variable part, for reading a live pipeline back. */
export const processorIdPrefix = {
  pattern: `${OWNED_PREFIX}pattern_`,
  threshold: `${OWNED_PREFIX}threshold_`,
  /** Deliberately carries no `order`: a pure reorder must not look like remove + add (docs/01 §6). */
  exception: `${OWNED_PREFIX}exception_`,
  /** The shared exact-match lookup: by detector id or by event name. */
  defaultBy: `${OWNED_PREFIX}default_by_`,
} as const;

/** The id of each kind of generated processor. A rule's id is part of its processor's id. */
export const processorId = {
  pattern: (ruleId: string) => `${processorIdPrefix.pattern}${ruleId}`,
  threshold: (ruleId: string) => `${processorIdPrefix.threshold}${ruleId}`,
  exception: (ruleId: string) => `${processorIdPrefix.exception}${ruleId}`,
  defaultBy: (by: "detector" | "event_name") =>
    `${processorIdPrefix.defaultBy}${by}`,
  defaultCombine: `${OWNED_PREFIX}default_combine`,
  applySeverity: `${OWNED_PREFIX}apply_severity`,
  securityContext: `${OWNED_PREFIX}security_context`,
} as const;

/** The scratch fields (`dt.temp.*`, dropped by Grail) the generated DQL passes along. */
export const TEMP = {
  /** What the rules decided; the combiner reads it. */
  default: "dt.temp.sev_default",
  /** Only while both lookup rules and threshold/pattern rules exist: each writes its own field. */
  defaultKeyed: "dt.temp.sev_default_keyed",
  defaultNum: "dt.temp.sev_default_num",
  exception: "dt.temp.sev_exception",
  final: "dt.temp.sev_final",
} as const;
