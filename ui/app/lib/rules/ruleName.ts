/**
 * The names a rule shows: the label conditions in words, and the default name derived from a
 * rule's target and conditions. Pure.
 */

import { roleLabel, type RoleRegistry } from "../types/registry";
import { getConditions, isException, type Rule } from "../types/rule";
import type { MatchMode } from "./candidate";

export function conditionsSummary(registry: RoleRegistry, rule: Rule): string {
  const parts = getConditions(rule)
    .filter((c) => c.role !== null)
    .map(
      (c) =>
        `${roleLabel(registry, c.role)} = ${c.value === "" ? "(not set)" : c.value}`,
    );
  return parts.length > 0 ? parts.join(", ") : "(no conditions)";
}

/**
 * `Rule.name` is a required field (`validateRule` rejects an empty one), but it is pure UI
 * labelling -- nothing in the compiler reads it. Forcing the user to type a second, redundant
 * label in addition to the target/conditions they just picked produced a confusing "name cannot
 * be empty" rejection (the error prefix falls back to the generated `rule_id`, which looks like
 * a bug report, not a usable message). Derive a sensible default instead, so leaving the Name
 * field blank just works.
 */
export function deriveRuleName(params: {
  typedName: string;
  matchMode: MatchMode;
  eventName: string;
  detectorId: string | null;
  detectorName: (id: string) => string;
  conditionsSummaryText?: string;
}): string {
  const typed = params.typedName.trim();
  if (typed !== "") return typed;

  const target =
    params.matchMode === "detector"
      ? params.detectorId !== null
        ? `Detector: ${params.detectorName(params.detectorId)}`
        : "(no detector selected)"
      : params.eventName.trim() !== ""
        ? params.eventName.trim()
        : "(any event)";

  return params.conditionsSummaryText &&
    params.conditionsSummaryText !== "(no conditions)"
    ? `${target} -- ${params.conditionsSummaryText}`
    : target;
}

/**
 * The name to show in the editor's Name field when editing: a name the app derived itself
 * ("Detector: CPU Custom", or the event name) is not shown as typed, otherwise choosing another
 * target would keep the old target's name.
 */
export function typedNameOf(
  editing: Rule,
  registry: RoleRegistry,
  detectorName: (id: string) => string,
): string {
  const auto = deriveRuleName({
    typedName: "",
    matchMode: editing.detector_id !== null ? "detector" : "event",
    eventName: editing.event_name ?? "",
    detectorId: editing.detector_id,
    detectorName,
    conditionsSummaryText: isException(editing)
      ? conditionsSummary(registry, editing)
      : undefined,
  });
  const looksAuto =
    editing.name === auto ||
    (editing.detector_id !== null && editing.name.startsWith("Detector: "));
  return looksAuto ? "" : editing.name;
}
