import { emptyRegistry, type RoleRegistry } from "../types/registry";
import { newProfile } from "../config/profiles";
import { buildDiscoveryQuery } from "../queries/discovery";
import { quickstartScope } from "./quickstartScope";

const withProfiles = (
  defaultMatcher: string,
  extra: { name: string; matcher: string }[],
  catchAll?: string,
): RoleRegistry => {
  const base: RoleRegistry = {
    ...emptyRegistry(),
    routeMatcher: defaultMatcher,
  };
  const profiles = extra.map((e) => ({
    ...newProfile(e.name, base),
    routeMatcher: e.matcher,
  }));
  return { ...base, profiles, catchAllProfileId: catchAll };
};

describe("quickstartScope", () => {
  it("uses the profile's own matcher", () => {
    const r = withProfiles("true", [
      { name: "BU1", matcher: 'matchesValue(primary_tags.bu, "bu1")' },
    ]);
    expect(quickstartScope(r, "bu1")).toEqual({
      kind: "matcher",
      filter: 'matchesValue(primary_tags.bu, "bu1")',
    });
  });

  it("looks at every event when the matcher is true", () => {
    expect(quickstartScope(withProfiles(" TRUE ", []), "default").kind).toBe(
      "everything",
    );
  });

  it("has nothing to look at without a matcher", () => {
    const r = withProfiles("true", [{ name: "New", matcher: "  " }]);
    expect(quickstartScope(r, "new")).toEqual({
      kind: "no-matcher",
      filter: null,
    });
  });

  it("gives the catch-all every event the other profiles do not take", () => {
    const r = withProfiles(
      "ignored",
      [
        { name: "BU1", matcher: 'matchesValue(a, "1")' },
        { name: "BU2", matcher: 'matchesValue(a, "2") or isNull(a)' },
        { name: "Empty", matcher: "" },
      ],
      "default",
    );
    expect(quickstartScope(r, "default")).toEqual({
      kind: "catch-all",
      filter:
        'not (matchesValue(a, "1")) and not (matchesValue(a, "2") or isNull(a))',
    });
  });

  it("gives a lone catch-all every event", () => {
    expect(
      quickstartScope(withProfiles("x", [], "default"), "default"),
    ).toEqual({ kind: "catch-all", filter: null });
  });
});

describe("buildDiscoveryQuery with a filter", () => {
  it("filters right after the fetch, and not at all without one", () => {
    const q = buildDiscoveryQuery("30d", undefined, 'matchesValue(a, "1")');
    expect(q.split("\n").slice(0, 2)).toEqual([
      "fetch dt.davis.events, from:-30d",
      '| filter matchesValue(a, "1")',
    ]);
    expect(buildDiscoveryQuery("7d")).not.toContain("| filter");
  });
});
