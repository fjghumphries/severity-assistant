/**
 * Duplicating a profile: a new profile with copies of the source's rules and exceptions, its
 * fallback severity and security context, but its own name, pipeline and a NEW matcher. Safe by
 * construction: the copy has its own generated pipeline id, nothing is deployed and no route exists
 * until the user publishes and enables it, and it is never the catch-all. Pure.
 */

import { matcherProblems } from "../compiler/syntax";
import type { Profile, RoleRegistry } from "../types/registry";
import { generateRuleId, type Rule } from "../types/rule";
import { effectiveRegistry, listProfiles, newProfile } from "./profiles";

/** A matcher with spacing and case folded, so "the same matcher" is found despite formatting.
 * Spacing around brackets and commas goes too: it is never meaningful in a matcher. */
export function matcherKey(matcher: string): string {
  return matcher
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([(),])\s*/g, "$1")
    .toLowerCase();
}

/** Why a copy cannot take this matcher (empty = fine). `registry` includes the profiles drafted so
 * far. The matcher must differ from every other profile's, the source's included, so two routes do
 * not take the same events; the catch-all's "every event" counts as its matcher. */
export function duplicateMatcherProblems(
  registry: RoleRegistry,
  matcher: string,
): string[] {
  const text = matcher.trim();
  if (text === "") return ["Enter which events the copy takes."];
  const problems = matcherProblems(text);
  if (matcherKey(text) === "true")
    return [
      ...problems,
      "A matcher that takes every event is a catch-all: tick Catch-all in the profile's Edit dialog instead.",
    ];
  const key = matcherKey(text);
  for (const p of listProfiles(registry)) {
    const taken = effectiveRegistry(registry, p.id).routeMatcher;
    if (matcherKey(taken) === key)
      problems.push(
        `"${p.name}" already takes exactly these events: give the copy a different matcher.`,
      );
  }
  return problems;
}

/** Why a copy cannot have this name (empty = fine). */
export function duplicateNameProblems(
  registry: RoleRegistry,
  name: string,
): string[] {
  const n = name.trim();
  if (n === "") return ["Give the copy a name."];
  return listProfiles(registry).some(
    (p) => p.name.trim().toLowerCase() === n.toLowerCase(),
  )
    ? [`Another profile is already called "${n}".`]
    : [];
}

/** The same rules with new ids. Everything else, including the order of the exceptions, is kept. */
export function copyRules(rules: Rule[]): Rule[] {
  return rules.map((r) => ({ ...r, rule_id: generateRuleId() }));
}

/** The new profile and its rules. Throws if the name or matcher would be refused, so a caller
 * that skipped the checks cannot store a clash. */
export function planDuplicate(
  registry: RoleRegistry,
  sourceId: string,
  name: string,
  matcher: string,
  sourceRules: Rule[],
): { profile: Profile; rules: Rule[] } {
  const problems = [
    ...duplicateNameProblems(registry, name),
    ...duplicateMatcherProblems(registry, matcher),
  ];
  if (problems.length > 0) throw new Error(problems[0]);
  const source = effectiveRegistry(registry, sourceId);
  const base = newProfile(name, registry);
  const profile: Profile = {
    ...base,
    routeMatcher: matcher.trim(),
    defaultSeverity: { ...source.defaultSeverity },
    securityContext: { ...(source.securityContext ?? { mode: "none" }) },
  };
  return { profile, rules: copyRules(sourceRules) };
}
