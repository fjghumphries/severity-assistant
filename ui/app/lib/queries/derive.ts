import { DiscoveryRow } from "../types/discovery";

export interface EventCatalogueEntry {
  eventName: string;
  count: number;
  /** Distinct `event.severity` values seen for this name; "" means no severity. */
  severities: string[];
  /** The anomaly detectors this name came from, when it came from any. */
  detectorIds?: string[];
}

/** Distinct event names in the discovery result, ordered by volume descending. */
export function deriveEventCatalogue(
  rows: DiscoveryRow[],
): EventCatalogueEntry[] {
  const byName = new Map<
    string,
    { count: number; severities: Set<string>; detectors: Set<string> }
  >();
  for (const row of rows) {
    const name = row["event.name"];
    const entry = byName.get(name) ?? {
      count: 0,
      severities: new Set<string>(),
      detectors: new Set<string>(),
    };
    entry.count += row.c;
    entry.severities.add(row["event.severity"] ?? "");
    if (row.detector) entry.detectors.add(row.detector);
    byName.set(name, entry);
  }
  return Array.from(byName.entries())
    .map(([eventName, e]) => ({
      eventName,
      count: e.count,
      // Sorted, "" (no severity) last, so similar event names are still told apart by what
      // severity they carry today.
      severities: [...e.severities].sort((a, b) =>
        a === "" ? 1 : b === "" ? -1 : a.localeCompare(b),
      ),
      detectorIds: [...e.detectors].sort(),
    }))
    .sort((a, b) => b.count - a.count);
}
