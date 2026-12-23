/**
 * The role registry: which tenant field or tag backs each semantic role, plus global
 * compiler/pipeline settings. See docs/03-config-store-and-rule-model.md Part 1.
 *
 * Stored as a single JSON blob in the App State Service (cross-user, app-wide) under
 * APP_STATE_KEY -- see lib/config/registry.ts.
 */

import { SAFE_DEFAULT_MATCHER } from "../config/matcherPresets";

export type RoleCardinality = "single" | "multi";

export interface RoleDefinition {
  /** Stable identifier. Rules reference this, never the raw field path. */
  role: string;
  /** UI display name, shown everywhere instead of the Grail field path. */
  label: string;
  /** The tenant field or tag backing this role, e.g. "primary_tags.bu". Remappable. */
  field: string;
  /** Only "single" roles may be used in rules (D10) -- multi-value fields are read-only. */
  cardinality: RoleCardinality;
  /** Disabled roles are hidden from the rule editor but not deleted. */
  enabled: boolean;
}

export type DefaultSeverityMode = "leave" | "set" | "flag";

export interface DefaultSeverity {
  mode: DefaultSeverityMode;
  /** Required when mode is "set" or "flag". A string "1".."5". */
  value?: string;
}

/** How the app sets `dt.security_context` (who may see the events, via IAM). "none" = the app
 * leaves the stage alone, and anything already there is preserved. */
export type SecurityContextMode = "none" | "field" | "constant";

export interface SecurityContextSetting {
  mode: SecurityContextMode;
  /** "field": the event field to copy from, e.g. primary_tags.bu. "constant": the literal value. */
  value?: string;
}

/**
 * An additional, independent pipeline + route managed by the app (the "default" profile is the
 * registry's own top-level fields, unchanged from before profiles existed). Roles are shared;
 * everything here is per profile, and so are the rules (see `rulesKeyFor`).
 */
export interface Profile {
  /** Stable slug, used in the rules storage key and the pipeline's customId. */
  id: string;
  /** Shown in the app and in the pipeline/route names so managed objects are identifiable. */
  name: string;
  pipelineCustomId: string;
  routeMatcher: string;
  defaultSeverity: DefaultSeverity;
  securityContext?: SecurityContextSetting;
}

export interface RoleRegistry {
  maxConditionsPerRule: number;
  roles: RoleDefinition[];
  defaultSeverity: DefaultSeverity;
  /** OpenPipeline routing matcher for this app's route. New installs take only opted-in events. */
  routeMatcher: string;
  pipelineCustomId: string;
  /** Optional: registries saved before this existed have none, which means mode "none". */
  securityContext?: SecurityContextSetting;
  /** Additional profiles beyond the default one. Absent = only the default profile. */
  profiles?: Profile[];
  /**
   * The id of the ONE profile that takes every event no other profile takes ("catch-all"), or
   * absent. A single field, so two catch-alls cannot exist. Its route is always placed after the
   * app's other routes, and its matcher is always "every event" (see `effectiveRegistry`).
   */
  catchAllProfileId?: string;
  /**
   * The order of the specific profiles (profile ids, first = wins where matchers overlap), which the
   * app's routes follow. The catch-all is never listed: it is always last. A profile missing from
   * the list (a new one) counts as last among the specific ones; ids of removed profiles are ignored.
   * Absent = the order the profiles are listed in. See `orderedProfileIds`.
   */
  profileOrder?: string[];
  /** The first profile's own name (it is the registry's top-level fields). Absent = "Default". */
  defaultProfileName?: string;
  /** True once the first profile was removed: it is no longer listed. Never the last profile. */
  defaultProfileRemoved?: boolean;
  /** Set only on the per-profile view built by `effectiveRegistry`, never stored. */
  pipelineDisplayName?: string;
  /** Set only on the per-profile view built by `effectiveRegistry`, never stored. */
  routeDescription?: string;
}

export const DEFAULT_MAX_CONDITIONS_PER_RULE = 4;

/**
 * How many conditions one rule may combine: one per usable label (each label at most once), up to
 * the four slots a rule can store. Derived, never typed: a larger number would let the editor offer
 * a fifth condition that the rule record silently drops, widening what the rule matches.
 */
export function derivedMaxConditions(roles: RoleDefinition[]): number {
  return Math.max(1, Math.min(4, usableRoles(roles).length));
}

/** A label's display name, falling back to its id when it was removed ("" for no label). */
export const roleLabel = (
  registry: Pick<RoleRegistry, "roles">,
  role: string | null,
): string =>
  role === null
    ? ""
    : (registry.roles.find((r) => r.role === role)?.label ?? role);

type UsabilityFields = Pick<RoleDefinition, "enabled" | "cardinality">;

/** A label a rule or matcher can use: switched on and single-valued (a multi-value field cannot be compared). */
export const isUsableRole = (r: UsabilityFields): boolean =>
  r.enabled && r.cardinality === "single";

export const usableRoles = <T extends UsabilityFields>(roles: T[]): T[] =>
  roles.filter(isUsableRole);

/** Usable labels that are also mapped to a tenant field (a blank field matches nothing). */
export const mappedRoles = <T extends UsabilityFields & { field: string }>(
  roles: T[],
): T[] => roles.filter((r) => isUsableRole(r) && r.field.trim() !== "");

/** The four built-in roles from the original test tenant (docs/10-phase0-results.md). Used only
 * as a starting point for the guided setup flow -- never assumed to exist without user
 * confirmation, since field names differ per tenant. */
export const BUILT_IN_ROLE_TEMPLATES: { role: string; label: string }[] = [
  { role: "business_unit", label: "Business Unit" },
  { role: "application", label: "Application" },
  { role: "tier", label: "Tier" },
  { role: "stage", label: "Stage" },
];

/** A stored registry with any missing field filled from a fresh install's value, so a registry that
 * was emptied (`{}`, as a reset does when deleting is not permitted) or saved by an older version
 * still has a route matcher, roles and the rest. Stored values always win. */
export function withRegistryDefaults(
  stored: Partial<RoleRegistry>,
): RoleRegistry {
  return { ...emptyRegistry(), ...stored };
}

export function emptyRegistry(): RoleRegistry {
  return {
    maxConditionsPerRule: DEFAULT_MAX_CONDITIONS_PER_RULE,
    roles: [],
    defaultSeverity: { mode: "leave" },
    routeMatcher: SAFE_DEFAULT_MATCHER,
    pipelineCustomId: "pipeline_severity_assistant_v1",
  };
}
