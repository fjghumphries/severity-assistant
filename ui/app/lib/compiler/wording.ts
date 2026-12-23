/**
 * Plain-language processor descriptions. Pure: shown in the OpenPipeline UI, where a person reads
 * what each generated processor does. Nothing parses these for logic; `deploy/describe.ts` only
 * strips the prefix to get a fallback title for a rule that no longer exists.
 */

import { DefaultSeverity, RoleRegistry, roleLabel } from "../types/registry";
import { getConditions, Rule } from "../types/rule";
import { allBoundsSet, parseBounds } from "../rules/bounds";
import { APP_NAME } from "./names";
import { MAX_DESCRIPTION_CHARS } from "./validate";

export const DESCRIPTION_PREFIX = `${APP_NAME}: `;
// Headroom under the platform limit that validate.ts enforces.
const MAX_CHARS = MAX_DESCRIPTION_CHARS - 12;

const clip = (s: string): string =>
  s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS - 3)}...` : s;

export const withPrefix = (text: string): string =>
  clip(`${DESCRIPTION_PREFIX}${text}`);

/** How a rule's event name is compared, as a verb phrase; null for an exact match (each caller words
 * that case its own way). */
export function matchPhrase(rule: Rule): "contains" | "starts with" | null {
  return rule.event_name_match === "contains"
    ? "contains"
    : rule.event_name_match === "startsWith"
      ? "starts with"
      : null;
}

/** "events named "Foo"", "events whose name contains "Foo"", or the detector the rule is keyed on. */
export function describeTarget(rule: Rule): string {
  if (rule.event_name !== null) {
    const phrase = matchPhrase(rule);
    return phrase
      ? `events whose name ${phrase} "${rule.event_name}"`
      : `events named "${rule.event_name}"`;
  }
  if (rule.detector_id !== null) {
    return `events from the anomaly detector in rule "${rule.name}"`;
  }
  return "any event";
}

/** " when Business Unit = bu1 and Tier = bronze", or "" when the rule has no conditions. */
export function describeWhen(rule: Rule, registry: RoleRegistry): string {
  const parts = getConditions(rule)
    .filter((c) => c.role !== null)
    .map((c) => {
      const label = roleLabel(registry, c.role);
      return (c.value ?? "") === ""
        ? `${label} is not set`
        : `${label} = ${c.value}`;
    });
  return parts.length > 0 ? ` when ${parts.join(" and ")}` : "";
}

/** ">=50 -> 1, >=20 -> 2, else 5" from the rule's bounds; "else 5" only when all four are set. */
export function describeBands(rule: Rule): string {
  const bounds = parseBounds(rule.threshold_bounds);
  const bands = bounds.flatMap((b, i) =>
    b === null ? [] : [`>=${b} -> ${i + 1}`],
  );
  return (
    allBoundsSet(bounds)
      ? [...bands, "else 5"]
      : [...bands, "below that, no severity from this rule"]
  ).join(", ");
}

/** What a threshold rule does, for use in a sentence: the number comes from event.description. */
export const THRESHOLD_SOURCE = "from a number in the event description";

export function describeFallback(setting: DefaultSeverity): string {
  if (setting.mode === "leave") return "keep their own severity";
  if (setting.mode === "flag")
    return `get severity ${setting.value} and are flagged sa.unmatched`;
  return `get severity ${setting.value}`;
}
