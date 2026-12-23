import type { ProfileBudget } from "../../lib/fleet/budget";
import type { ProfileStatusKey } from "../../lib/fleet/fleet";
import type { RoleRegistry } from "../../lib/types/registry";

/** One row of the table: the profile as drafted, plus whatever the tenant says about it. */
export interface Row {
  id: string;
  name: string;
  isDefault: boolean;
  /** What the profile takes (the drafted matcher; "true" for the catch-all). */
  matcher: string;
  pipelineCustomId: string;
  active: boolean;
  unsaved: boolean;
  /** The one profile that takes every event no other profile takes. */
  catchAll: boolean;
}

/** A row with what the filters and the status column need. */
export interface FleetRow extends Row {
  status: ProfileStatusKey;
  ruleCount: number | null;
  ruleCountFailed: boolean;
  /** Position among the profiles, 0-based: the order their routes should have. */
  order: number;
  /** How full the fuller platform budget is (lookup data or processors); null until read. */
  budget: ProfileBudget | null;
  /** The catch-all's route has another app route below it (it must be last). */
  catchAllNotLast: boolean;
}

/** The first profile is the registry's own fields; they are drafted like any other profile's. */
export type FirstFields = Pick<
  RoleRegistry,
  "routeMatcher" | "defaultSeverity" | "securityContext"
>;
