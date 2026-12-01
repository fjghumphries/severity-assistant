import { compile } from "../compiler";
import { buildDeployPlan, type LivePipeline } from "../deploy/plan";
import type { RoleRegistry } from "../types/registry";
import type { ProfileRulesRead } from "./readAllRules";
import { effectiveRegistry, listProfiles } from "./profiles";

/**
 * The profiles whose deployed pipeline no longer matches what their current rules would produce
 * (the same comparison the Pipeline screen makes, for every profile at once). A profile that is
 * not deployed, whose rules could not be read, or whose live pipeline could not be read is left
 * out: unknown is not "pending". Rules that no longer compile count as pending. A difference in
 * processor wording only does not.
 */
export function profilesWithPendingChanges(
  registry: RoleRegistry,
  allRules: ProfileRulesRead[],
  livePipelines: Map<string, LivePipeline>,
): Set<string> {
  const pending = new Set<string>();
  for (const p of listProfiles(registry)) {
    const reg = effectiveRegistry(registry, p.id);
    const live = livePipelines.get(reg.pipelineCustomId);
    const read = allRules.find((r) => r.profileId === p.id);
    if (!live || !read || read.failed) continue;
    const compiled = compile(read.rules, reg);
    if (!compiled.ok) {
      pending.add(p.id);
      continue;
    }
    const plan = buildDeployPlan(compiled.pipeline, live);
    if (!(plan.noChange || plan.wordingOnly)) pending.add(p.id);
  }
  return pending;
}
