import { findDuplicateDefaultTargets, validateRule } from "./validateRule";
import { RoleRegistry } from "../types/registry";
import { emptyRule, Rule, setConditions } from "../types/rule";

const registry = {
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
} as unknown as RoleRegistry;

function keyedDefault(over: Partial<Rule> = {}): Rule {
  return {
    ...emptyRule(),
    name: "r",
    event_name: "CPU saturation",
    severity: "3",
    ...over,
  };
}

describe("validateRule", () => {
  it("allows '|' in event names and condition values (no composite key any more)", () => {
    const def = keyedDefault({ event_name: "Disk | inode usage" });
    expect(validateRule(def, registry)).toEqual([]);
    const exc = setConditions({ ...def, order: 1 }, [
      { role: "business_unit", value: "retail|emea" },
    ]);
    expect(validateRule(exc, registry)).toEqual([]);
  });

  it("allows 'contains' and 'starts with' on a fixed-severity rule (it gets a processor of its own)", () => {
    expect(
      validateRule(keyedDefault({ event_name_match: "contains" }), registry),
    ).toEqual([]);
    expect(
      validateRule(keyedDefault({ event_name_match: "startsWith" }), registry),
    ).toEqual([]);
  });

  it("refuses a pattern too short to be meaningful", () => {
    const issues = validateRule(
      keyedDefault({ event_name: "ab", event_name_match: "startsWith" }),
      registry,
    );
    expect(issues.map((i) => i.field)).toContain("event_name");
    expect(validateRule(keyedDefault({ event_name: "ab" }), registry)).toEqual(
      [],
    );
  });

  it("an exact rule and a pattern with the same text are not duplicates", () => {
    const rules = [
      keyedDefault({ rule_id: "a", event_name: "CPU Alert" }),
      keyedDefault({
        rule_id: "b",
        event_name: "CPU Alert",
        event_name_match: "startsWith",
      }),
    ];
    expect(findDuplicateDefaultTargets(rules)).toEqual([]);
    const same = [
      ...rules,
      keyedDefault({
        rule_id: "c",
        event_name: "CPU Alert",
        event_name_match: "startsWith",
      }),
    ];
    expect(findDuplicateDefaultTargets(same)).toHaveLength(1);
  });

  it("still allows 'contains' on a keyed exception", () => {
    const exc = setConditions(
      keyedDefault({ event_name_match: "contains", order: 1 }),
      [{ role: "business_unit", value: "retail" }],
    );
    expect(validateRule(exc, registry)).toEqual([]);
  });
});
