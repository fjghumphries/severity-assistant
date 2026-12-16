/**
 * One row of the combined discovery query result.
 *
 * See docs/03-config-store-and-rule-model.md Part 4 and docs/10-phase0-results.md:
 * a single query over the 2h window returns every (event.name x role values x severity)
 * combination actually seen in the tenant. Everything else (event picker, value pickers,
 * match preview, coverage, severity distribution) is derived from this one cached result
 * client-side -- no further queries.
 */
export interface DiscoveryRow {
  "event.name": string;
  bu: string | null;
  app: string | null;
  tier: string | null;
  stage: string | null;
  "event.severity": string | null;
  /** `event.type`, e.g. CUSTOM_ALERT or PROBLEM_UPDATE (housekeeping, not an alert). */
  "event.type"?: string | null;
  /** The anomaly detector that raised the event (its settings object id), when it has one. */
  detector?: string | null;
  c: number;
  /** A label beyond the four built-in ones: `r_<role id>` (see `queries/discoveryColumns.ts`). */
  [extra: `r_${string}`]: string | null | undefined;
}

/** The four fixed columns, one per built-in label (Business Unit, Application, Tier, Stage). */
export const ROLE_COLUMNS = ["bu", "app", "tier", "stage"] as const;
export type LegacyColumn = (typeof ROLE_COLUMNS)[number];
/** A discovery column holding one label's value: a fixed one, or `r_<role id>` for any other label. */
export type RoleColumn = LegacyColumn | `r_${string}`;

export const ROLE_LABELS: Record<LegacyColumn, string> = {
  bu: "Business Unit",
  app: "Application",
  tier: "Tier",
  stage: "Stage",
};

/** Discovery query timeframe options, per docs/10-phase0-results.md query cost rules. */
export type DiscoveryWindow = "2h" | "24h" | "7d";

/** The Quickstart's periods (see `QUICKSTART_WINDOWS`). */
export type QuickstartWindow = "24h" | "7d" | "14d" | "30d";

export const DISCOVERY_WINDOWS: { value: DiscoveryWindow; label: string }[] = [
  { value: "2h", label: "Last 2 hours" },
  { value: "24h", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
];

/** The Quickstart's periods. It runs once, on request, so it may look further back; 7 days is
 * the default because the scan grows with the period (about 100 GB for 30 days on a large tenant). */
export const QUICKSTART_WINDOWS: { value: QuickstartWindow; label: string }[] =
  [
    { value: "24h", label: "Last 24 hours" },
    { value: "7d", label: "Last 7 days" },
    { value: "14d", label: "Last 14 days" },
    { value: "30d", label: "Last 30 days" },
  ];
