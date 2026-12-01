import { emptyRegistry, type RoleRegistry } from "../types/registry";
import { emptyRule, setConditions, type Rule } from "../types/rule";
import type { DiscoveryRow } from "../types/discovery";
import { explainRecentEvents } from "./recent";

const registry: RoleRegistry = {
  ...emptyRegistry(),
  roles: [
    {
      role: "business_unit",
      label: "Business Unit",
      field: "primary_tags.bu",
      cardinality: "single",
      enabled: true,
    },
  ],
};
const row = (
  name: string,
  bu: string | null,
  sev: string | null,
  c: number,
  detector: string | null = null,
): DiscoveryRow => ({
  "event.name": name,
  bu,
  app: null,
  tier: null,
  stage: null,
  "event.severity": sev,
  detector,
  c,
});
const def = (id: string, over: Partial<Rule>): Rule => ({
  ...emptyRule(),
  rule_id: id,
  name: id,
  severity: "3",
  ...over,
});

describe("explainRecentEvents", () => {
  const rules = [
    def("cpu-rule", { event_name: "CPU", severity: "3" }),
    setConditions(
      def("cpu-exc", { event_name: "CPU", severity: "1", order: 1 }),
      [{ role: "business_unit", value: "retail" }],
    ),
  ];

  it("gives each distinct event the severity the rules would give it, with what decides", () => {
    const out = explainRecentEvents(
      [
        row("CPU", "retail", "5", 10),
        row("CPU", "trading", "5", 4),
        row("Disk", "retail", "4", 7),
      ],
      rules,
      registry,
    );
    const by = (bu: string, name: string) =>
      out.find((o) => o.eventName === name && o.labels.includes(bu));
    expect(by("retail", "CPU")).toMatchObject({
      severity: "1",
      source: "exception",
      arrived: "5",
    });
    expect(by("trading", "CPU")).toMatchObject({
      severity: "3",
      source: "default",
    });
    const disk = out.find((o) => o.eventName === "Disk");
    expect(disk).toMatchObject({
      severity: null,
      source: "no-rule",
      why: "No rule matches",
    });
  });

  it("orders by volume and limits the list", () => {
    const out = explainRecentEvents(
      [
        row("A", null, null, 1),
        row("B", null, null, 9),
        row("C", null, null, 5),
      ],
      [],
      registry,
      2,
    );
    expect(out.map((o) => o.eventName)).toEqual(["B", "C"]);
  });

  it("matches a detector rule by the detector the event came from, and marks by-value rules", () => {
    const byValue = def("bv", {
      detector_id: "d1",
      rule_type: "threshold",
      severity: null,
      parse_pattern: "DATA 'x 'INT:sa_v",
      threshold_bounds: "70,,,",
    });
    const out = explainRecentEvents(
      [
        row("CPU Custom Alert on a", null, "3", 5, "d1"),
        row("Other", null, "3", 2, "d2"),
      ],
      [byValue],
      registry,
    );
    expect(out.find((o) => o.detectorId === "d1")?.byValue).toBe(true);
    expect(out.find((o) => o.detectorId === "d2")?.byValue).toBe(false);
  });
});
