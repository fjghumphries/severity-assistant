import type { RoleRegistry } from "../types/registry";
import { emptyRule, type Rule } from "../types/rule";
import {
  copyRules,
  duplicateMatcherProblems,
  duplicateNameProblems,
  matcherKey,
  planDuplicate,
} from "./duplicateProfile";

const registry = (over: Partial<RoleRegistry> = {}): RoleRegistry => ({
  maxConditionsPerRule: 4,
  roles: [],
  defaultSeverity: { mode: "set", value: "3" },
  securityContext: { mode: "field", value: "primary_tags.bu" },
  routeMatcher: `matchesValue(primary_tags.bu, "trading")`,
  pipelineCustomId: "pipeline_severity_assistant_v1",
  profiles: [
    {
      id: "retail",
      name: "Retail",
      pipelineCustomId: "pipeline_severity_assistant_retail",
      routeMatcher: `matchesValue(primary_tags.bu, "retail")`,
      defaultSeverity: { mode: "set", value: "4" },
      securityContext: { mode: "constant", value: "retail" },
    },
  ],
  ...over,
});

const rule = (over: Partial<Rule>): Rule => ({
  ...emptyRule(),
  rule_id: "r_orig",
  name: "Rule",
  event_name: "CPU",
  severity: "2",
  ...over,
});

describe("duplicateMatcherProblems", () => {
  const r = registry();
  it("accepts a new matcher", () => {
    expect(
      duplicateMatcherProblems(r, `matchesValue(primary_tags.bu, "energy")`),
    ).toEqual([]);
  });
  it("refuses an empty matcher and a function the platform rejects", () => {
    expect(duplicateMatcherProblems(r, "  ")).toHaveLength(1);
    expect(duplicateMatcherProblems(r, `contains(x, "y")`)[0]).toMatch(
      /not allowed/,
    );
  });
  it("refuses the same matcher as any other profile, whatever the spacing or case", () => {
    expect(
      duplicateMatcherProblems(
        r,
        ` matchesValue( primary_tags.bu,   "RETAIL" ) `,
      ),
    ).toEqual([expect.stringContaining('"Retail" already takes')]);
    expect(
      duplicateMatcherProblems(r, `matchesValue(primary_tags.bu, "trading")`),
    ).toEqual([expect.stringContaining('"Default" already takes')]);
  });
  it("refuses a matcher that takes every event: that is the catch-all's", () => {
    expect(duplicateMatcherProblems(r, "true")[0]).toMatch(/catch-all/);
  });
  it("counts the catch-all's matcher as every event, whatever was typed on it", () => {
    const withCatchAll = registry({ catchAllProfileId: "retail" });
    expect(
      duplicateMatcherProblems(
        withCatchAll,
        `matchesValue(primary_tags.bu, "retail")`,
      ),
    ).toEqual([]);
  });
});

describe("duplicateNameProblems", () => {
  it("refuses an empty name and a name already used, ignoring case", () => {
    const r = registry();
    expect(duplicateNameProblems(r, " ")).toHaveLength(1);
    expect(duplicateNameProblems(r, "retail")).toHaveLength(1);
    expect(duplicateNameProblems(r, "default")).toHaveLength(1);
    expect(duplicateNameProblems(r, "Retail EU")).toEqual([]);
  });
});

describe("copyRules", () => {
  it("gives every rule a fresh id and keeps the rest, including exception order", () => {
    const rules = [
      rule({ rule_id: "r_a", order: null }),
      rule({
        rule_id: "r_b",
        md1_role: "business_unit",
        md1_value: "x",
        order: 0,
      }),
      rule({
        rule_id: "r_c",
        md1_role: "business_unit",
        md1_value: "y",
        order: 1,
      }),
    ];
    const copy = copyRules(rules);
    expect(copy.map((r) => r.order)).toEqual([null, 0, 1]);
    expect(copy.map((r) => r.name)).toEqual(["Rule", "Rule", "Rule"]);
    const ids = copy.map((r) => r.rule_id);
    expect(new Set(ids).size).toBe(3);
    expect(ids.some((id) => ["r_a", "r_b", "r_c"].includes(id))).toBe(false);
  });
});

describe("planDuplicate", () => {
  it("copies the source's fallback and security context, with its own id, pipeline and matcher", () => {
    const { profile, rules } = planDuplicate(
      registry(),
      "retail",
      "Retail EU",
      `matchesValue(primary_tags.bu, "retail-eu")`,
      [rule({})],
    );
    expect(profile).toMatchObject({
      id: "retail-eu",
      name: "Retail EU",
      pipelineCustomId: "pipeline_severity_assistant_retail_eu",
      routeMatcher: `matchesValue(primary_tags.bu, "retail-eu")`,
      defaultSeverity: { mode: "set", value: "4" },
      securityContext: { mode: "constant", value: "retail" },
    });
    expect(rules).toHaveLength(1);
  });

  it("copies the first profile's own fields when it is the source", () => {
    const { profile } = planDuplicate(
      registry(),
      "default",
      "Trading EU",
      `matchesValue(primary_tags.bu, "trading-eu")`,
      [],
    );
    expect(profile.defaultSeverity).toEqual({ mode: "set", value: "3" });
    expect(profile.securityContext).toEqual({
      mode: "field",
      value: "primary_tags.bu",
    });
  });

  it("does not share objects with the source", () => {
    const r = registry();
    const { profile } = planDuplicate(
      r,
      "retail",
      "Copy",
      `matchesValue(primary_tags.bu, "copy")`,
      [],
    );
    profile.defaultSeverity.value = "1";
    expect(r.profiles?.[0].defaultSeverity.value).toBe("4");
  });

  it("is never a catch-all and starts with no catch-all flag on the registry", () => {
    const r = registry({ catchAllProfileId: "retail" });
    const { profile } = planDuplicate(
      r,
      "retail",
      "Copy",
      `matchesValue(primary_tags.bu, "copy")`,
      [],
    );
    expect("catchAll" in profile).toBe(false);
    expect(profile.routeMatcher).not.toBe("true");
  });

  it("refuses a matcher another profile already has", () => {
    expect(() =>
      planDuplicate(
        registry(),
        "retail",
        "Copy",
        `matchesValue(primary_tags.bu, "retail")`,
        [],
      ),
    ).toThrow(/already takes/);
  });
});

describe("matcherKey", () => {
  it("folds spacing and case", () => {
    expect(matcherKey("  A   b ")).toBe("a b");
    expect(matcherKey(" f( x ,  y ) ")).toBe("f(x,y)");
  });
});
