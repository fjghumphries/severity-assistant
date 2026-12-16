import type { DiscoveryWindow, QuickstartWindow } from "../types/discovery";
import {
  slotColumns,
  uniqueColumns,
  type RoleColumnDef,
} from "./discoveryColumns";

/**
 * The one combined discovery query the whole app is built around.
 *
 * Query cost in Dynatrace is driven by bytes scanned, and `dt.davis.events` is a fetch
 * view that rejects both `bucket:` and `samplingRatio:` (measured in docs/10-phase0-results.md).
 * The only lever is the time window, and filters do not reduce scanned bytes -- every 2h
 * query scans ~18.8 MB regardless of what it filters on. So instead of issuing a query per
 * picker, per keystroke, or per rule, this single query returns every
 * (event.name x role values x severity) combination seen in the window, and the rest of the
 * app (event picker, role value pickers, live match preview, coverage view, severity
 * distribution) is derived from this one cached result set client-side.
 *
 * The `arrayFirst(x), toString(x)` normalization on each role field is mandatory, not
 * stylistic: Phase 0 found the same tag field arriving as either a plain string ("bu1") or a
 * single-element array (["bu1"]), and `toString(array("bu1"))` returns the literal string
 * `["bu1"]` -- brackets and quotes included. Without this normalization the UI would offer
 * `["bu1"]` as a distinct value from `bu1`, and a rule authored against one shape would
 * silently never match events carrying the other. See docs/01-openpipeline-verified-facts.md
 * fact 4c and docs/10-phase0-results.md.
 */
export function buildDiscoveryQuery(
  window: DiscoveryWindow | QuickstartWindow = "2h",
  columns: readonly RoleColumnDef[] = defaultColumns(),
  /** A DQL condition keeping only some events (the Quickstart's profile scope). It narrows the
   * result, not the bytes scanned. */
  filter: string | null = null,
): string {
  const cols = uniqueColumns(columns);
  const width = Math.max(...cols.map((c) => c.column.length));
  const adds = cols
    .map(
      ({ column, field }) =>
        `${column.padEnd(width)} = coalesce(arrayFirst(${field}), toString(${field}))`,
    )
    .join(",\n            ");
  const where = filter ? `\n| filter ${filter}` : "";
  return `fetch dt.davis.events, from:-${window}${where}
| fieldsAdd ${adds}
| fieldsAdd event.severity = toString(event.severity),
            event.type = toString(event.type),
            detector = toString(dt.settings.object_id)
| summarize c = count(), by:{event.name, ${[...cols.map((c) => c.column), "event.severity", "event.type", "detector"].join(", ")}}
| sort c desc
| limit 2000`;
}

/** The original four fixed columns on their original fields (no registry). */
function defaultColumns(): RoleColumnDef[] {
  return slotColumns(null);
}
