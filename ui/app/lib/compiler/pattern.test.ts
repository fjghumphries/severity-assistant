import { emptyRegistry } from "../types/registry";
import { emptyRule, type Rule } from "../types/rule";
import { compile } from "./compile";
import { checkProcessorSyntax } from "./syntax";

const registry = () => ({ ...emptyRegistry() });
const rule = (over: Partial<Rule>): Rule => ({
  ...emptyRule(),
  rule_id: over.rule_id ?? "r",
  name: over.rule_id ?? "r",
  rule_type: "keyed",
  severity: "3",
  ...over,
});

const processors = (rules: Rule[]) => {
  const r = compile(rules, registry());
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.pipeline.processing.processors;
};
const byId = (rules: Rule[]) => processors(rules).map((p) => p.id);

describe("a fixed severity on an event-name pattern", () => {
  const pattern = rule({
    rule_id: "p1",
    event_name: "CPU Custom Alert detected on ",
    event_name_match: "startsWith",
    severity: "2",
  });

  it("gets its own processor with a wildcard matcher, not a lookup row", () => {
    const ps = processors([pattern]);
    const p = ps.find((x) => x.id === "sevassist_pattern_p1");
    expect(p).toBeDefined();
    expect(p?.matcher).toBe(
      'matchesValue(event.name, "CPU Custom Alert detected on *")',
    );
    expect(p?.dql?.script).toBe('fieldsAdd dt.temp.sev_default = "2"');
    expect(ps.some((x) => x.id.startsWith("sevassist_default_by_"))).toBe(
      false,
    );
  });

  it("contains uses wildcards on both sides", () => {
    const ps = processors([
      rule({
        rule_id: "c1",
        event_name: "frontend01",
        event_name_match: "contains",
      }),
    ]);
    expect(ps.find((x) => x.id === "sevassist_pattern_c1")?.matcher).toBe(
      'matchesValue(event.name, "*frontend01*")',
    );
  });

  it("an exact rule still wins: patterns write the number field and are merged behind the lookup", () => {
    const exact = rule({
      rule_id: "e1",
      event_name: "Disk full",
      severity: "1",
    });
    const ps = processors([pattern, exact]);
    const ids = ps.map((p) => p.id);
    expect(ids.indexOf("sevassist_pattern_p1")).toBeLessThan(
      ids.indexOf("sevassist_default_by_event_name"),
    );
    expect(
      ps.find((x) => x.id === "sevassist_pattern_p1")?.dql?.script,
    ).toContain("dt.temp.sev_default_num");
    expect(
      ps.find((x) => x.id === "sevassist_default_combine")?.dql?.script,
    ).toContain("coalesce(dt.temp.sev_default_keyed, dt.temp.sev_default_num)");
  });

  it("applies the shortest pattern first so the more specific one wins", () => {
    const short = rule({
      rule_id: "zz-short",
      event_name: "CPU Custom",
      event_name_match: "startsWith",
      severity: "4",
    });
    const long = rule({
      rule_id: "aa-long",
      event_name: "CPU Custom Alert detected on ",
      event_name_match: "startsWith",
      severity: "1",
    });
    const ids = byId([long, short]);
    expect(ids.indexOf("sevassist_pattern_zz-short")).toBeLessThan(
      ids.indexOf("sevassist_pattern_aa-long"),
    );
  });

  it("every generated processor passes the app's own syntax check", () => {
    const exact = rule({
      rule_id: "e1",
      event_name: "Disk full",
      severity: "1",
    });
    const r = compile([pattern, exact], registry());
    expect(r.ok).toBe(true);
    if (r.ok)
      expect(checkProcessorSyntax(r.pipeline.processing.processors)).toEqual(
        [],
      );
  });

  it("an exception on a pattern still compiles as before", () => {
    const exception = rule({
      rule_id: "x1",
      event_name: "CPU Custom",
      event_name_match: "startsWith",
      md1_role: "stage",
      md1_value: "prod",
      order: 0,
      severity: "1",
    });
    const reg = {
      ...registry(),
      roles: [
        {
          role: "stage",
          label: "Stage",
          field: "primary_tags.stage",
          cardinality: "single" as const,
          enabled: true,
        },
      ],
    };
    const r = compile([exception], reg);
    expect(r.ok).toBe(true);
  });
});
