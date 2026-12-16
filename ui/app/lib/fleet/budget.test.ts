import { profileBudget } from "./budget";
import type { RoleRegistry } from "../types/registry";
import { emptyRule, setConditions, type Rule } from "../types/rule";

const registry: RoleRegistry = {
  maxConditionsPerRule: 4,
  roles: [
    {
      role: "business_unit",
      label: "Business Unit",
      field: "primary_tags.bu",
      cardinality: "single",
      enabled: true,
    },
  ],
  defaultSeverity: { mode: "leave" },
  routeMatcher: "true",
  pipelineCustomId: "pipeline_severity_assistant_v1",
};

let n = 0;
const rule = (over: Partial<Rule>): Rule => ({
  ...emptyRule(),
  rule_id: `r_b_${n++}`,
  name: "Rule",
  updated_by: "test@example.com",
  ...over,
});

describe("profileBudget", () => {
  it("is empty without rules", () => {
    expect(profileBudget([], registry)).toEqual({ kind: "empty" });
  });

  it("reports the lookup as the limit for a few fixed-severity rules", () => {
    const b = profileBudget(
      [rule({ event_name: "CPU Saturation", severity: "3" })],
      registry,
    );
    expect(b.kind).toBe("used");
    if (b.kind !== "used") return;
    expect(b.binding).toBe("lookup");
    expect(b.level).toBe("ok");
    expect(b.percent).toBeLessThan(5);
  });

  it("reports the processors as the limit when there are many exceptions", () => {
    const exceptions = Array.from({ length: 300 }, (_, i) =>
      setConditions(
        rule({ event_name: `Event ${i}`, severity: "2", order: i }),
        [{ role: "business_unit", value: `BU${i}` }],
      ),
    );
    const b = profileBudget(exceptions, registry);
    expect(b.kind).toBe("used");
    if (b.kind !== "used") return;
    expect(b.binding).toBe("processors");
    expect(b.percent).toBeGreaterThanOrEqual(30);
  });

  it("is invalid when the rules do not compile", () => {
    expect(
      profileBudget([rule({ event_name: null, detector_id: null })], registry),
    ).toEqual({ kind: "invalid" });
  });
});
