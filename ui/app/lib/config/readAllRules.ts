import { stateClient } from "@dynatrace-sdk/client-state";

import type { RoleRegistry } from "../types/registry";
import { isMissingKey } from "./appStateErrors";
import type { ProfileRules } from "./labelImpact";
import { listProfiles, rulesKeyFor } from "./profiles";
import { normalizeRuleRecord } from "./rulesSerialization";

/** A profile's rules, plus whether they could not be read: a failed read is not "no rules". */
export interface ProfileRulesRead extends ProfileRules {
  failed: boolean;
}

/** Reads one profile's stored rules. A missing key counts as no rules; any other failure is flagged. */
async function readProfileRules(p: {
  id: string;
  name: string;
}): Promise<ProfileRulesRead> {
  try {
    const res = await stateClient.getAppState({ key: rulesKeyFor(p.id) });
    const parsed = JSON.parse(res.value || "[]") as Record<string, unknown>[];
    return {
      profileId: p.id,
      profileName: p.name,
      rules: parsed.map(normalizeRuleRecord),
      failed: false,
    };
  } catch (e) {
    return {
      profileId: p.id,
      profileName: p.name,
      rules: [],
      failed: !isMissingKey(e),
    };
  }
}

/** Reads one profile's stored rules (one App State read); null when the registry has no such profile. */
export async function readProfileRulesChecked(
  registry: RoleRegistry,
  profileId: string,
): Promise<ProfileRulesRead | null> {
  const p = listProfiles(registry).find((x) => x.id === profileId);
  return p ? readProfileRules(p) : null;
}

/** Reads every profile's stored rules. A missing key counts as no rules; any other failure is
 * reported per profile so a screen can say so instead of showing an empty list. */
export async function readAllRulesChecked(
  registry: RoleRegistry,
): Promise<ProfileRulesRead[]> {
  return Promise.all(listProfiles(registry).map(readProfileRules));
}

/** Reads every profile's stored rules (a missing key counts as no rules). */
export async function readAllRules(
  registry: RoleRegistry,
): Promise<ProfileRules[]> {
  return (await readAllRulesChecked(registry)).map((p) => ({
    profileId: p.profileId,
    profileName: p.profileName,
    rules: p.rules,
  }));
}
