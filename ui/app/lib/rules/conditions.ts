/**
 * The label-condition rows of the exception editor. Pure: which rows to start with, which roles
 * another row has already taken, and whether one more row may be added.
 */

import { getConditions, type Rule, type RuleCondition } from "../types/rule";

export const emptyCondition = (): RuleCondition => ({ role: null, value: "" });

/** The rows an editor opens with: the rule's own conditions, else one blank row. */
export function initialConditions(editing: Rule | null): RuleCondition[] {
  const existing = editing
    ? getConditions(editing).filter((c) => c.role !== null)
    : [];
  return existing.length > 0 ? existing : [emptyCondition()];
}

/** Roles taken by the other rows, which this row's picker must not offer again. */
export function otherUsedRoles(
  conditions: readonly RuleCondition[],
  index: number,
): string[] {
  return conditions
    .filter((_, idx) => idx !== index)
    .map((c) => c.role)
    .filter((r): r is string => r !== null);
}

/** One condition at first; the next appears once every row has a label, up to the maximum. */
export function canAddCondition(
  conditions: readonly RuleCondition[],
  max: number,
): boolean {
  return conditions.length < max && conditions.every((c) => c.role !== null);
}
