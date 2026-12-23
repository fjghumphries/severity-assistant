import { emptyRegistry } from "../types/registry";
import { emptyRule, setConditions, type Rule } from "../types/rule";
import { conditionsSummary, deriveRuleName, typedNameOf } from "./ruleName";

const registry = {
  ...emptyRegistry(),
  roles: [
    {
      role: "tier",
      label: "Tier",
      field: "primary_tags.tier",
      cardinality: "single" as const,
      enabled: true,
    },
  ],
};
const detectorName = (id: string) => (id === "d1" ? "CPU Custom" : "?");
const exception = (over: Partial<Rule> = {}): Rule =>
  setConditions({ ...emptyRule(), name: "x", ...over }, [
    { role: "tier", value: "gold" },
  ]);

describe("rule names", () => {
  it("summarises conditions in the user's words", () => {
    expect(conditionsSummary(registry, exception())).toBe("Tier = gold");
    expect(conditionsSummary(registry, emptyRule())).toBe("(no conditions)");
    expect(
      conditionsSummary(
        registry,
        setConditions(emptyRule(), [{ role: "tier", value: "" }]),
      ),
    ).toBe("Tier = (not set)");
  });

  it("derives a name from the target and conditions", () => {
    const base = {
      typedName: "  ",
      matchMode: "event" as const,
      eventName: " CPU ",
      detectorId: null,
      detectorName,
    };
    expect(deriveRuleName(base)).toBe("CPU");
    expect(deriveRuleName({ ...base, eventName: "" })).toBe("(any event)");
    expect(
      deriveRuleName({ ...base, conditionsSummaryText: "Tier = gold" }),
    ).toBe("CPU -- Tier = gold");
    expect(
      deriveRuleName({ ...base, conditionsSummaryText: "(no conditions)" }),
    ).toBe("CPU");
    expect(
      deriveRuleName({ ...base, matchMode: "detector", detectorId: "d1" }),
    ).toBe("Detector: CPU Custom");
    expect(deriveRuleName({ ...base, matchMode: "detector" })).toBe(
      "(no detector selected)",
    );
    expect(deriveRuleName({ ...base, typedName: " Mine " })).toBe("Mine");
  });

  describe("typedNameOf", () => {
    it("hides a name the app derived, shows one the user typed", () => {
      const auto = exception({ event_name: "CPU", name: "CPU -- Tier = gold" });
      expect(typedNameOf(auto, registry, detectorName)).toBe("");
      const typed = exception({ event_name: "CPU", name: "My rule" });
      expect(typedNameOf(typed, registry, detectorName)).toBe("My rule");
    });

    it("treats any 'Detector: ' name on a detector rule as derived", () => {
      const stale = {
        ...emptyRule(),
        detector_id: "d1",
        name: "Detector: Old name",
      };
      expect(typedNameOf(stale, registry, detectorName)).toBe("");
      const typed = { ...stale, name: "Custom" };
      expect(typedNameOf(typed, registry, detectorName)).toBe("Custom");
    });
  });
});
