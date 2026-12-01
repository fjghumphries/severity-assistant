import { compile } from "../compiler";
import type { LivePipeline, LivePipelineValue } from "../deploy/plan";
import { emptyRegistry, type RoleRegistry } from "../types/registry";
import { emptyRule, type Rule } from "../types/rule";
import { profilesWithPendingChanges } from "./pendingChanges";
import type { ProfileRulesRead } from "./readAllRules";

const registry = (): RoleRegistry => ({
  ...emptyRegistry(),
  routeMatcher: "true",
});
const rule: Rule = {
  ...emptyRule(),
  rule_id: "r1",
  name: "r1",
  event_name: "CPU",
  severity: "2",
};
const read = (rules: Rule[], failed = false): ProfileRulesRead => ({
  profileId: "default",
  profileName: "Default",
  rules,
  failed,
});
const liveFor = (rules: Rule[], reg: RoleRegistry): LivePipeline => {
  const c = compile(rules, reg);
  if (!c.ok) throw new Error("does not compile");
  return {
    objectId: "o1",
    updateToken: "t1",
    value: c.pipeline as unknown as LivePipelineValue,
  };
};

describe("profilesWithPendingChanges", () => {
  it("is empty when the live pipeline matches the rules", () => {
    const reg = registry();
    const live = new Map([[reg.pipelineCustomId, liveFor([rule], reg)]]);
    expect(profilesWithPendingChanges(reg, [read([rule])], live).size).toBe(0);
  });

  it("flags a profile whose rules changed since it was deployed", () => {
    const reg = registry();
    const live = new Map([[reg.pipelineCustomId, liveFor([rule], reg)]]);
    const changed = { ...rule, severity: "1" };
    expect([
      ...profilesWithPendingChanges(reg, [read([changed])], live),
    ]).toEqual(["default"]);
  });

  it("leaves out a profile that is not deployed or whose rules could not be read", () => {
    const reg = registry();
    expect(
      profilesWithPendingChanges(reg, [read([rule])], new Map()).size,
    ).toBe(0);
    const live = new Map([[reg.pipelineCustomId, liveFor([rule], reg)]]);
    expect(profilesWithPendingChanges(reg, [read([], true)], live).size).toBe(
      0,
    );
  });
});
