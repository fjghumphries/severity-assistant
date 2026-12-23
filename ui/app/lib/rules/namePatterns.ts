/**
 * Event names that carry a variable part, usually a host ("CPU Custom Alert detected on
 * tomcat-frontend01 :dev-bu1-bronze"), would need one rule per host. This finds the repeated
 * wording in the names the tenant produced and offers it as one "starts with" pattern. Pure.
 */

import type { EventCatalogueEntry } from "../queries/derive";

export type NameEntry = Pick<
  EventCatalogueEntry,
  "eventName" | "count" | "detectorIds"
>;

export interface NamePattern {
  /** The shared text, ending at a word boundary, for a "starts with" rule. */
  prefix: string;
  /** How many distinct event names share it. */
  names: number;
  /** How many events carried those names in the window. */
  occurrences: number;
  examples: string[];
  /** The one anomaly detector all these events come from, or null when mixed or unknown. */
  detectorId: string | null;
}

export interface PatternOptions {
  /** Fewer distinct names than this is not worth a pattern. */
  minNames?: number;
  /** A shared prefix shorter than this is too vague to offer. */
  minPrefix?: number;
  limit?: number;
}

const firstWords = (name: string, n: number): string =>
  name.trim().split(/\s+/).slice(0, n).join(" ").toLowerCase();

/** The longest common prefix of the names, cut back to just after the last space. */
function sharedPrefix(names: string[]): string {
  let prefix = names[0];
  for (const name of names.slice(1)) {
    let i = 0;
    while (i < prefix.length && i < name.length && prefix[i] === name[i]) i++;
    prefix = prefix.slice(0, i);
    if (prefix === "") return "";
  }
  // Cut back to a word boundary so "...tomcat-frontend0" does not become the pattern.
  const cut = prefix.lastIndexOf(" ");
  return cut === -1 ? "" : prefix.slice(0, cut + 1);
}

export function suggestNamePatterns(
  entries: readonly NameEntry[],
  opts: PatternOptions = {},
): NamePattern[] {
  const { minNames = 3, minPrefix = 8, limit = 6 } = opts;
  const groups = new Map<string, NameEntry[]>();
  for (const e of entries) {
    const key = firstWords(e.eventName, 2);
    if (key === "") continue;
    const list = groups.get(key) ?? [];
    list.push(e);
    groups.set(key, list);
  }
  const out = new Map<string, NamePattern>();
  for (const list of groups.values()) {
    const distinct = [...new Set(list.map((e) => e.eventName))];
    if (distinct.length < minNames) continue;
    const prefix = sharedPrefix(distinct);
    if (prefix.trim().length < minPrefix) continue;
    // Names that are exactly the prefix are not variants of it.
    const variants = list.filter((e) => e.eventName.length > prefix.length);
    if (new Set(variants.map((e) => e.eventName)).size < minNames) continue;
    const existing = out.get(prefix);
    const names = new Set(variants.map((e) => e.eventName));
    const detectors = new Set(variants.flatMap((e) => e.detectorIds ?? []));
    const everyHasOne = variants.every((e) => (e.detectorIds ?? []).length > 0);
    const detectorId =
      everyHasOne && detectors.size === 1 ? [...detectors][0] : null;
    out.set(prefix, {
      prefix,
      names: (existing?.names ?? 0) + names.size,
      occurrences:
        (existing?.occurrences ?? 0) +
        variants.reduce((n, e) => n + e.count, 0),
      examples: [...(existing?.examples ?? []), ...names].slice(0, 3),
      detectorId:
        existing === undefined
          ? detectorId
          : existing.detectorId === detectorId
            ? detectorId
            : null,
    });
  }
  return [...out.values()]
    .sort((a, b) => b.occurrences - a.occurrences)
    .slice(0, limit);
}
