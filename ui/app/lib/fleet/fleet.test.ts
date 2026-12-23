import { APP_NAME } from "../compiler/names";
import { emptyRegistry } from "../types/registry";
import { emptyRule, type Rule } from "../types/rule";
import {
  BY_VALUE,
  catchAllNotLast,
  filterByProfileName,
  filterProfiles,
  filterRuleRows,
  flattenRules,
  labelValueOptions,
  matcherBreadth,
  NO_PROFILE_FILTERS,
  NO_RULE_FILTERS,
  profileIssue,
  profileStatusKey,
  needsAttention,
  profileKpis,
  profileTabCounts,
  ruleKpis,
  type ProfileFacts,
} from "./fleet";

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

const rule = (patch: Partial<Rule>): Rule => ({
  ...emptyRule(),
  rule_id: "r1",
  name: "n",
  severity: "3",
  ...patch,
});

describe("profile filters", () => {
  const p = (patch: Partial<ProfileFacts>): ProfileFacts => ({
    name: "Alpha",
    matcher: 'matchesValue(primary_tags.bu, "a")',
    status: "live",
    ruleCount: 3,
    ...patch,
  });
  const rows = [
    p({}),
    p({ name: "Beta", status: "not-deployed", ruleCount: 0 }),
    p({ name: "Gamma", matcher: "true" }),
    p({ name: "Delta", matcher: "", ruleCount: null }),
  ];

  it("returns everything with no filters", () => {
    expect(filterProfiles(rows, NO_PROFILE_FILTERS)).toHaveLength(4);
  });

  it("searches name and matcher, case-insensitively", () => {
    expect(
      filterProfiles(rows, { ...NO_PROFILE_FILTERS, query: "GAMM" }).map(
        (r) => r.name,
      ),
    ).toEqual(["Gamma"]);
    expect(
      filterProfiles(rows, { ...NO_PROFILE_FILTERS, query: "matchesvalue" }),
    ).toHaveLength(2);
  });

  it("combines facets with AND across facets and OR within one", () => {
    const f = { ...NO_PROFILE_FILTERS, statuses: ["live", "not-deployed"] };
    expect(filterProfiles(rows, f)).toHaveLength(4);
    expect(
      filterProfiles(rows, { ...f, breadth: ["every"] }).map((r) => r.name),
    ).toEqual(["Gamma"]);
  });

  it("filters by matcher breadth", () => {
    expect(matcherBreadth("true")).toBe("every");
    expect(matcherBreadth("  ")).toBe("unset");
    expect(
      filterProfiles(rows, { ...NO_PROFILE_FILTERS, breadth: ["every"] }).map(
        (r) => r.name,
      ),
    ).toEqual(["Gamma"]);
  });

  it("filters empty profiles but keeps rows whose count is still unknown", () => {
    const names = filterProfiles(rows, {
      ...NO_PROFILE_FILTERS,
      contents: ["empty"],
    }).map((r) => r.name);
    expect(names).toEqual(["Beta", "Delta"]);
  });
});

describe("rule rows", () => {
  const all = [
    {
      profileId: "b",
      profileName: "Beta",
      rules: [
        rule({ rule_id: "x", event_name: "Disk full", severity: "2" }),
        rule({
          rule_id: "y",
          event_name: "Disk full",
          md1_role: "tier",
          md1_value: "Prod",
          order: 1,
          severity: "1",
        }),
      ],
    },
    {
      profileId: "a",
      profileName: "Alpha",
      rules: [
        rule({
          rule_id: "x",
          detector_id: "det-1",
          rule_type: "threshold",
          severity: null,
          enabled: false,
        }),
      ],
    },
  ];
  const rows = flattenRules(all, registry, (id) => `Name of ${id}`);

  it("keeps same-named rule ids of different profiles apart", () => {
    expect(new Set(rows.map((r) => r.key)).size).toBe(3);
  });

  it("sorts by profile, then target, rule before exception", () => {
    expect(rows.map((r) => `${r.profileName}/${r.kind}`)).toEqual([
      "Alpha/rule",
      "Beta/rule",
      "Beta/exception",
    ]);
  });

  it("describes targets, conditions and by-value severity", () => {
    expect(rows[0].target).toBe("Detector: Name of det-1");
    expect(rows[0].severity).toBe(BY_VALUE);
    expect(rows[2].conditions).toBe("Tier = Prod");
  });

  it("filters by profile, kind, target type, severity, state and label value", () => {
    const f = NO_RULE_FILTERS;
    expect(filterRuleRows(rows, { ...f, profiles: ["b"] })).toHaveLength(2);
    expect(filterRuleRows(rows, { ...f, kinds: ["exception"] })).toHaveLength(
      1,
    );
    expect(filterRuleRows(rows, { ...f, targets: ["detector"] })).toHaveLength(
      1,
    );
    expect(
      filterRuleRows(rows, { ...f, severities: [BY_VALUE, "1"] }),
    ).toHaveLength(2);
    expect(filterRuleRows(rows, { ...f, states: ["off"] })).toHaveLength(1);
    expect(
      filterRuleRows(rows, { ...f, labelValues: ["tier=Prod"] }),
    ).toHaveLength(1);
    expect(filterRuleRows(rows, { ...f, query: "disk" })).toHaveLength(2);
  });

  it("offers only the label values rules actually use", () => {
    expect(labelValueOptions(rows, registry)).toEqual([
      { key: "tier=Prod", label: "Tier = Prod", count: 1 },
    ]);
  });
});

describe("KPIs", () => {
  it("counts what needs attention and what is empty", () => {
    const k = profileKpis([
      { status: "live", ruleCount: 2 },
      { status: "not-deployed", ruleCount: 3 },
      { status: "shadowed", ruleCount: null },
      { status: "deployed", ruleCount: 1 },
      { status: "not-deployed", ruleCount: 0 },
    ]);
    expect(k).toEqual({
      profiles: 5,
      live: 1,
      attention: 2,
      empty: 1,
    });
  });

  it("counts rules, exceptions, off and by-value", () => {
    const rows = flattenRules(
      [
        {
          profileId: "a",
          profileName: "A",
          rules: [
            rule({ rule_id: "1", event_name: "E" }),
            rule({
              rule_id: "2",
              event_name: "E",
              md1_role: "tier",
              md1_value: "x",
              order: 1,
              enabled: false,
            }),
            rule({
              rule_id: "3",
              event_name: "F",
              rule_type: "threshold",
              severity: null,
            }),
          ],
        },
        { profileId: "b", profileName: "B", rules: [] },
      ],
      registry,
      (id) => id,
    );
    expect(ruleKpis(rows)).toEqual({
      rules: 2,
      exceptions: 1,
      profilesWithRules: 1,
      off: 1,
      byValue: 1,
    });
  });
});

describe("quick tabs and issues", () => {
  const f = (patch: Partial<ProfileFacts>): ProfileFacts => ({
    name: "P",
    matcher: 'matchesValue(a, "b")',
    status: "live",
    ruleCount: 2,
    ...patch,
  });

  it("counts each tab", () => {
    expect(
      profileTabCounts([
        f({}),
        f({ status: "not-deployed", ruleCount: 3 }),
        f({ status: "deployed" }),
        f({ status: "not-deployed", ruleCount: 0 }),
      ]),
    ).toEqual({ all: 4, attention: 1, live: 1, empty: 1 });
  });

  it("names the most important problem first", () => {
    expect(profileIssue(f({}))).toBeNull();
    expect(profileIssue(f({ matcher: "" }))?.tone).toBe("critical");
    expect(profileIssue(f({ status: "shadowed" }))?.tone).toBe("critical");
    expect(
      profileIssue(f({ status: "not-deployed", ruleCount: 3 }))?.text,
    ).toMatch(/Not deployed/);
    expect(profileIssue(f({ ruleCount: 0, status: "deployed" }))?.text).toBe(
      "No rules yet",
    );
    expect(profileIssue(f({ matcher: "true" }))?.text).toMatch(/every event/);
  });
});

describe("a live route with no rules", () => {
  const f = (patch: Partial<ProfileFacts>): ProfileFacts => ({
    name: "P",
    matcher: 'matchesValue(a, "b")',
    status: "live",
    ruleCount: 0,
    ...patch,
  });

  it("is a warning and needs attention", () => {
    const issue = profileIssue(f({}));
    expect(issue?.tone).toBe("warning");
    expect(issue?.text).toMatch(/live but there are no rules/);
    expect(needsAttention(f({}))).toBe(true);
  });

  it("is not raised while the rules are unread, or when there are rules, or the route is off", () => {
    expect(profileIssue(f({ ruleCount: null }))).toBeNull();
    expect(profileIssue(f({ ruleCount: 2 }))).toBeNull();
    expect(profileIssue(f({ status: "not-routed" }))?.text).toBe(
      "No rules yet",
    );
    expect(needsAttention(f({ ruleCount: null }))).toBe(false);
  });
});

describe("empty profiles, the catch-all and attention", () => {
  const f = (patch: Partial<ProfileFacts>): ProfileFacts => ({
    name: "P",
    matcher: 'matchesValue(a, "b")',
    status: "not-deployed",
    ruleCount: 0,
    ...patch,
  });

  it("a profile with no rules that was never deployed is not flagged", () => {
    expect(needsAttention(f({}))).toBe(false);
    expect(profileIssue(f({}))?.text).toBe("No rules yet");
    expect(needsAttention(f({ ruleCount: 2 }))).toBe(true);
  });

  it("a catch-all taking every event is expected, not a warning", () => {
    expect(
      profileIssue(
        f({ matcher: "true", status: "live", ruleCount: 2, catchAll: true }),
      ),
    ).toBeNull();
    expect(
      profileIssue(f({ matcher: "true", status: "live", ruleCount: 2 }))?.text,
    ).toMatch(/every event/);
  });

  it("a catch-all whose route is not last needs attention", () => {
    const x = f({
      matcher: "true",
      status: "live",
      ruleCount: 2,
      catchAll: true,
      catchAllNotLast: true,
    });
    expect(needsAttention(x)).toBe(true);
    expect(profileIssue(x)?.text).toMatch(/not last/);
  });
});

describe("profileStatusKey", () => {
  const base = {
    cannotRead: false,
    deployed: true,
    route: "live" as const,
    pending: false,
  };

  test("what cannot be known comes first: no access, then still loading", () => {
    expect(profileStatusKey({ ...base, cannotRead: true })).toBe("no-access");
    expect(profileStatusKey({ ...base, deployed: null })).toBe("loading");
  });

  test("not deployed, or deployed with the routing unread", () => {
    expect(profileStatusKey({ ...base, deployed: false, route: null })).toBe(
      "not-deployed",
    );
    expect(profileStatusKey({ ...base, route: null })).toBe("deployed");
  });

  test("each route state maps to its status", () => {
    expect(profileStatusKey(base)).toBe("live");
    expect(profileStatusKey({ ...base, route: "outdated" })).toBe("outdated");
    expect(profileStatusKey({ ...base, route: "shadowed" })).toBe("shadowed");
    expect(profileStatusKey({ ...base, route: "disabled" })).toBe("not-routed");
    expect(profileStatusKey({ ...base, route: "absent" })).toBe("not-routed");
  });

  test("changes since the last deploy show only on a route that is live or switched off", () => {
    expect(profileStatusKey({ ...base, pending: true })).toBe(
      "changes-pending",
    );
    expect(
      profileStatusKey({ ...base, route: "disabled", pending: true }),
    ).toBe("changes-pending");
    expect(
      profileStatusKey({ ...base, route: "shadowed", pending: true }),
    ).toBe("shadowed");
    expect(
      profileStatusKey({ ...base, route: "outdated", pending: true }),
    ).toBe("outdated");
  });
});

describe("filterByProfileName", () => {
  const rows = [{ name: "Payments" }, { name: "Retail Banking" }];
  it("returns every row for an empty or blank query", () => {
    expect(filterByProfileName(rows, "")).toHaveLength(2);
    expect(filterByProfileName(rows, "   ")).toHaveLength(2);
  });
  it("matches part of a name, ignoring case and surrounding spaces", () => {
    expect(filterByProfileName(rows, " bank ")).toEqual([
      { name: "Retail Banking" },
    ]);
    expect(filterByProfileName(rows, "zzz")).toEqual([]);
  });
});

describe("catchAllNotLast", () => {
  const entry = (pipelineId: string, managed = true) => ({
    description: managed ? `${APP_NAME}: ${pipelineId}` : pipelineId,
    enabled: true,
    matcher: "true",
    pipelineId,
    pipelineType: "davis.events",
  });
  const base = {
    profileId: "catch",
    pipelineCustomId: "pipe_catch",
    savedCatchAll: "catch" as string | null,
    pipelines: new Map([["pipe_catch", "obj-catch"]]),
    routing: [entry("obj-catch")],
  };

  it("is false for a profile that is not the saved catch-all", () => {
    expect(catchAllNotLast({ ...base, savedCatchAll: "other" })).toBe(false);
    expect(catchAllNotLast({ ...base, savedCatchAll: null })).toBe(false);
  });

  it("is false while the tenant is unread or the pipeline is not deployed", () => {
    expect(catchAllNotLast({ ...base, routing: null })).toBe(false);
    expect(catchAllNotLast({ ...base, pipelines: null })).toBe(false);
    expect(catchAllNotLast({ ...base, pipelines: new Map() })).toBe(false);
  });

  it("is true only when another app route sits below the catch-all's", () => {
    expect(catchAllNotLast(base)).toBe(false);
    expect(
      catchAllNotLast({
        ...base,
        routing: [entry("obj-catch"), entry("obj-other", false)],
      }),
    ).toBe(false);
    expect(
      catchAllNotLast({
        ...base,
        routing: [entry("obj-catch"), entry("obj-other")],
      }),
    ).toBe(true);
  });
});
