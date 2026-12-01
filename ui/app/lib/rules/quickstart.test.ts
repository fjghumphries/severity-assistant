import type { DiscoveryRow } from "../types/discovery";
import { emptyRegistry } from "../types/registry";
import { emptyRule, type Rule } from "../types/rule";
import { buildQuickstartRows, quickstartRules } from "./quickstart";

const row = (
  name: string,
  sev: string | null,
  c: number,
  detector: string | null = null,
  type: string | null = null,
): DiscoveryRow => ({
  "event.type": type,
  "event.name": name,
  bu: null,
  app: null,
  tier: null,
  stage: null,
  "event.severity": sev,
  detector,
  c,
});
const host = (h: string, c = 1, d: string | null = null) =>
  row(`Disk almost full on ${h}`, "3", c, d);
const nameOf = (id: string) => (id === "d1" ? "CPU Custom" : id);

describe("buildQuickstartRows", () => {
  it("one row per detector, with the names it raised folded in", () => {
    const rows = buildQuickstartRows(
      [
        row("CPU alert on a", "3", 5, "d1"),
        row("CPU alert on b", "3", 2, "d1"),
        row("Failure rate increase", "1", 9),
      ],
      [],
      nameOf,
    );
    const det = rows.find((r) => r.kind === "detector");
    expect(det).toMatchObject({
      label: "CPU Custom",
      events: 7,
      names: 2,
      arrived: "3",
    });
    expect(rows.find((r) => r.kind === "event")).toMatchObject({
      label: "Failure rate increase",
      arrived: "1",
    });
  });

  it("groups names that share wording into one starts-with row", () => {
    const rows = buildQuickstartRows(
      [host("a", 5), host("b", 4), host("c", 3), row("Other", null, 1)],
      [],
      nameOf,
    );
    const pattern = rows.find((r) => r.kind === "pattern");
    expect(pattern).toMatchObject({
      label: "Disk almost full on *",
      names: 3,
      events: 12,
      match: "startsWith",
    });
    // the three names are not also listed one by one
    expect(rows.filter((r) => r.kind === "event").map((r) => r.label)).toEqual([
      "Other",
    ]);
  });

  it("marks targets that already have a rule, and orders by volume", () => {
    const rule: Rule = { ...emptyRule(), event_name: "Other", severity: "2" };
    const rows = buildQuickstartRows(
      [row("Other", null, 1), row("Big", null, 50)],
      [rule],
      nameOf,
    );
    expect(rows.map((r) => r.label)).toEqual(["Big", "Other"]);
    expect(rows.find((r) => r.label === "Other")?.existing).toBe(true);
  });
});

describe("what the list leaves out", () => {
  const data = [
    row("Failure rate increase", "1", 9, null, "CUSTOM_ALERT"),
    row("Annotation", null, 1, null, "CUSTOM_ANNOTATION"),
    row(
      "Problem Update for classic problem -5832",
      null,
      1,
      null,
      "PROBLEM_UPDATE",
    ),
  ];

  it("hides problem updates and annotations unless asked", () => {
    expect(buildQuickstartRows(data, [], nameOf).map((r) => r.label)).toEqual([
      "Failure rate increase",
    ]);
    expect(
      buildQuickstartRows(data, [], nameOf, { includeSystem: true }),
    ).toHaveLength(3);
  });

  it("lists the events of an unknown detector by name, not as a detector", () => {
    const rows = buildQuickstartRows(
      [
        row("CPU alert on a", "3", 5, "gone"),
        row("CPU alert on b", "3", 2, "d1"),
      ],
      [],
      nameOf,
      { detectorKnown: (id) => id === "d1" },
    );
    expect(
      rows.filter((r) => r.kind === "detector").map((r) => r.target),
    ).toEqual(["d1"]);
    expect(rows.find((r) => r.kind === "event")?.label).toBe("CPU alert on a");
  });
});

describe("quickstartRules", () => {
  const reg = emptyRegistry();
  const rows = buildQuickstartRows(
    [
      row("CPU alert on a", "3", 5, "d1"),
      row("Failure rate increase", "1", 9),
      host("a", 5),
      host("b", 4),
      host("c", 3),
    ],
    [],
    nameOf,
  );
  const make = (choices: Record<string, string>, existing: Rule[] = []) =>
    quickstartRules(rows, choices, existing, reg, nameOf, "me@x", new Date());

  it("creates one fixed-severity rule per chosen row, and none for skipped ones", () => {
    const r = make({
      "detector:d1": "2",
      "event:Failure rate increase": "same",
    });
    expect(r.issues).toEqual([]);
    expect(r.rules).toHaveLength(2);
    const det = r.rules.find((x) => x.detector_id === "d1");
    expect(det).toMatchObject({
      severity: "2",
      rule_type: "keyed",
      event_name: null,
      order: null,
    });
    const ev = r.rules.find((x) => x.event_name === "Failure rate increase");
    expect(ev?.severity).toBe("1");
  });

  it("a pattern row becomes a starts-with rule", () => {
    const r = make({ "pattern:Disk almost full on ": "4" });
    expect(r.issues).toEqual([]);
    expect(r.rules[0]).toMatchObject({
      event_name: "Disk almost full on ",
      event_name_match: "startsWith",
      severity: "4",
    });
  });

  it("never creates a second rule for a target that already has one", () => {
    const existing: Rule = {
      ...emptyRule(),
      rule_id: "old",
      name: "old",
      detector_id: "d1",
      severity: "3",
    };
    const again = buildQuickstartRows(
      [row("CPU alert on a", "3", 5, "d1")],
      [existing],
      nameOf,
    );
    const r = quickstartRules(
      again,
      { "detector:d1": "1" },
      [existing],
      reg,
      nameOf,
      "me@x",
      new Date(),
    );
    expect(r.rules).toEqual([]);
  });

  it("says so when 'same as it arrives' has nothing to copy", () => {
    const noSev = buildQuickstartRows([row("Quiet", null, 3)], [], nameOf);
    const r = quickstartRules(
      noSev,
      { "event:Quiet": "same" },
      [],
      reg,
      nameOf,
      "me@x",
      new Date(),
    );
    expect(r.rules).toEqual([]);
    expect(r.issues[0]).toMatch(/no severity to use/);
  });
});
