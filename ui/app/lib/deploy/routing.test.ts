import {
  planRemoveRoute,
  describeRouteState,
  describeRouteStateFor,
  isLastAppRoute,
  planRoute,
  planRouteOrder,
  routeOrderDiffers,
  ROUTE_DESCRIPTION,
  RoutingEntry,
} from "./routing";

const entry = (
  pipelineId: string,
  o: Partial<RoutingEntry> = {},
): RoutingEntry => ({
  description: pipelineId,
  enabled: true,
  matcher: "true",
  pipelineId,
  pipelineType: "custom",
  ...o,
});

const OURS = "ours";

describe("planRoute", () => {
  test("enable adds our entry at the top and leaves every other entry untouched", () => {
    const old = entry("old", { enabled: false, matcher: "true " });
    const plan = planRoute([old], OURS, "true", "enable");
    expect(plan.entries).toHaveLength(2);
    expect(plan.entries[0]).toMatchObject({
      pipelineId: OURS,
      enabled: true,
      description: ROUTE_DESCRIPTION,
    });
    expect(plan.entries[1]).toBe(old);
    expect(plan.noChange).toBe(false);
  });

  test("an already-correct entry is a no-op", () => {
    const first = planRoute([], OURS, "true", "enable");
    expect(planRoute(first.entries, OURS, "true", "enable").noChange).toBe(
      true,
    );
  });

  test("an existing entry buried below another is moved to the top, not duplicated", () => {
    const plan = planRoute([entry("a"), entry(OURS)], OURS, "true", "enable");
    expect(plan.entries.map((e) => e.pipelineId)).toEqual([OURS, "a"]);
  });

  test("catch-all over enabled routes warns that they will starve", () => {
    const plan = planRoute([entry("a")], OURS, "true", "enable");
    expect(plan.shadowing.map((e) => e.pipelineId)).toEqual(["a"]);
    expect(plan.warnings.join(" ")).toMatch(/stop receiving/);
  });

  test("disable keeps the entry (and position) but turns it off", () => {
    const plan = planRoute([entry(OURS), entry("a")], OURS, "true", "disable");
    expect(plan.entries[0].enabled).toBe(false);
    expect(plan.entries[1].pipelineId).toBe("a");
    expect(plan.shadowing).toEqual([]);
  });

  test("unknown properties on our existing entry survive", () => {
    const plan = planRoute([entry(OURS, { extra: 1 })], OURS, "true", "enable");
    expect(plan.entries[0].extra).toBe(1);
  });
});

describe("describeRouteState", () => {
  test("absent / disabled / live", () => {
    expect(describeRouteState([entry("a")], OURS).state).toBe("absent");
    expect(
      describeRouteState([entry(OURS, { enabled: false })], OURS).state,
    ).toBe("disabled");
    expect(describeRouteState([entry(OURS)], OURS).state).toBe("live");
  });

  test("an enabled catch-all above ours is reported as shadowing it", () => {
    const s = describeRouteState([entry("a"), entry(OURS)], OURS);
    expect(s.state).toBe("shadowed");
    expect(s.shadowedBy.map((e) => e.pipelineId)).toEqual(["a"]);
  });

  test("a disabled catch-all above ours does not shadow it", () => {
    expect(
      describeRouteState([entry("a", { enabled: false }), entry(OURS)], OURS)
        .state,
    ).toBe("live");
  });
});

describe("planRemoveRoute", () => {
  it("removes only the app entry", () => {
    const r = planRemoveRoute([entry("ours"), entry("other")], "ours");
    expect(r.hadRoute).toBe(true);
    expect(r.entries.map((e) => e.pipelineId)).toEqual(["other"]);
  });

  it("reports when there was no app route", () => {
    expect(planRemoveRoute([entry("other")], "ours").hadRoute).toBe(false);
  });
});

describe("planRoute with several managed routes", () => {
  it("uses the given description and warns about other enabled app routes below it", () => {
    const current = [
      entry("other", {
        description: "Severity Assistant: Team A (managed by the app)",
      }),
    ];
    const plan = planRoute(
      current,
      "ours",
      'matchesValue(primary_tags.bu, "bu1")',
      "enable",
      "Severity Assistant: Team B (managed by the app)",
    );
    expect(plan.entries[0].description).toBe(
      "Severity Assistant: Team B (managed by the app)",
    );
    expect(plan.warnings.join(" ")).toMatch(/1 other Severity Assistant route/);
  });

  it("does not warn about unrelated routes", () => {
    const plan = planRoute(
      [entry("other")],
      "ours",
      'matchesValue(primary_tags.bu, "bu1")',
      "enable",
    );
    expect(plan.warnings.join(" ")).not.toMatch(/Severity Assistant route/);
  });
});

describe("describeRouteStateFor (matcher drift)", () => {
  const live = entry(OURS, { matcher: 'matchesValue(primary_tags.bu, "bu1")' });

  test("same matcher -> live, even with different whitespace", () => {
    expect(
      describeRouteStateFor(
        [live],
        OURS,
        'matchesValue(primary_tags.bu,   "bu1")',
      ).state,
    ).toBe("live");
  });

  test("a live route whose matcher was changed in the profile is outdated, and says what it takes now", () => {
    const r = describeRouteStateFor(
      [live],
      OURS,
      'matchesValue(primary_tags.landscape, "app1")',
    );
    expect(r.state).toBe("outdated");
    expect(r.liveMatcher).toBe('matchesValue(primary_tags.bu, "bu1")');
  });

  test("a disabled route is not outdated (enabling rewrites the matcher anyway)", () => {
    const off = entry(OURS, { enabled: false, matcher: "old" });
    expect(describeRouteStateFor([off], OURS, "new").state).toBe("disabled");
  });

  test("a shadowed route stays shadowed, the more serious problem", () => {
    const catchAll = entry("other");
    expect(
      describeRouteStateFor([catchAll, live], OURS, "something else").state,
    ).toBe("shadowed");
  });

  test("applying the update replaces the matcher", () => {
    const plan = planRoute([live], OURS, "new matcher", "enable");
    expect(plan.entries[0].matcher).toBe("new matcher");
    expect(plan.noChange).toBe(false);
  });
});

describe("catch-all placement", () => {
  const app = (id: string, name: string, o: Partial<RoutingEntry> = {}) =>
    entry(id, {
      description: `Severity Assistant: ${name} (managed by the app)`,
      matcher: 'matchesValue(primary_tags.bu, "x")',
      ...o,
    });

  it("goes right after the last other app route, not first", () => {
    const current = [app("a", "A"), app("b", "B"), entry("foreign")];
    const plan = planRoute(
      current,
      "catch",
      "true",
      "enable",
      "Severity Assistant: Rest (managed by the app)",
      "after-app-routes",
    );
    expect(plan.entries.map((e) => e.pipelineId)).toEqual([
      "a",
      "b",
      "catch",
      "foreign",
    ]);
  });

  it("goes first when there is no other app route", () => {
    const plan = planRoute(
      [entry("foreign")],
      "catch",
      "true",
      "enable",
      undefined,
      "after-app-routes",
    );
    expect(plan.entries.map((e) => e.pipelineId)).toEqual(["catch", "foreign"]);
  });

  it("a specific profile enabled later still goes above the catch-all", () => {
    const current = [app("a", "A"), app("catch", "Rest", { matcher: "true" })];
    const plan = planRoute(
      current,
      "b",
      'matchesValue(primary_tags.bu, "y")',
      "enable",
      "Severity Assistant: B (managed by the app)",
    );
    expect(plan.entries.map((e) => e.pipelineId)).toEqual(["b", "a", "catch"]);
  });

  it("moves an existing catch-all route down to the last app position", () => {
    const current = [
      app("catch", "Rest", { matcher: "true" }),
      app("a", "A"),
      app("b", "B"),
    ];
    expect(isLastAppRoute(current, "catch")).toBe(false);
    const plan = planRoute(
      current,
      "catch",
      "true",
      "enable",
      "Severity Assistant: Rest (managed by the app)",
      "after-app-routes",
    );
    expect(plan.entries.map((e) => e.pipelineId)).toEqual(["a", "b", "catch"]);
    expect(isLastAppRoute(plan.entries, "catch")).toBe(true);
  });

  it("does not warn that the app routes it sits below are shadowed", () => {
    const plan = planRoute(
      [app("a", "A")],
      "catch",
      "true",
      "enable",
      "Severity Assistant: Rest (managed by the app)",
      "after-app-routes",
    );
    expect(plan.warnings.join(" ")).not.toMatch(/will stop receiving/);
  });
});

describe("placement by profile order", () => {
  const order = ["a", "b", "c"];

  test("a new route goes just before the next app route in the order, foreign routes keep their places", () => {
    const current = [entry("a"), entry("foreign"), entry("c")];
    const plan = planRoute(current, "b", "x", "enable", undefined, {
      byOrder: order,
    });
    expect(plan.entries.map((e) => e.pipelineId)).toEqual([
      "a",
      "foreign",
      "b",
      "c",
    ]);
  });

  test("the first profile in the order goes before the other app routes, the last goes after them", () => {
    const withB = [entry("foreign"), entry("b")];
    expect(
      planRoute(withB, "a", "x", "enable", undefined, {
        byOrder: order,
      }).entries.map((e) => e.pipelineId),
    ).toEqual(["foreign", "a", "b"]);
    expect(
      planRoute(withB, "c", "x", "enable", undefined, {
        byOrder: order,
      }).entries.map((e) => e.pipelineId),
    ).toEqual(["foreign", "b", "c"]);
  });

  test("with no other app route it goes first, like before", () => {
    const plan = planRoute([entry("foreign")], "b", "x", "enable", undefined, {
      byOrder: order,
    });
    expect(plan.entries.map((e) => e.pipelineId)).toEqual(["b", "foreign"]);
  });

  test("an existing route is put where the order says, among the app's routes", () => {
    const current = [entry("c"), entry("a")];
    const plan = planRoute(current, "c", "x", "enable", undefined, {
      byOrder: order,
    });
    expect(plan.entries.map((e) => e.pipelineId)).toEqual(["a", "c"]);
  });
});

describe("routeOrderDiffers and planRouteOrder", () => {
  const order = ["a", "b", "c"];

  test("is false when the app routes follow the order, ignoring profiles with no route", () => {
    expect(
      routeOrderDiffers([entry("a"), entry("foreign"), entry("c")], order),
    ).toBe(false);
    expect(routeOrderDiffers([], order)).toBe(false);
  });

  test("is true when two app routes are swapped", () => {
    expect(routeOrderDiffers([entry("b"), entry("a")], order)).toBe(true);
  });

  test("rewrites only the app's own slots; foreign routes never move", () => {
    const current = [
      entry("c"),
      entry("foreign1"),
      entry("a"),
      entry("foreign2"),
      entry("b"),
    ];
    const plan = planRouteOrder(current, order);
    expect(plan.changed).toBe(true);
    expect(plan.entries.map((e) => e.pipelineId)).toEqual([
      "a",
      "foreign1",
      "b",
      "foreign2",
      "c",
    ]);
  });

  test("keeps each entry's own settings and reports no change when already in order", () => {
    const current = [entry("b", { enabled: false, matcher: "m" }), entry("a")];
    const plan = planRouteOrder(current, order);
    expect(plan.entries[1]).toMatchObject({
      pipelineId: "b",
      enabled: false,
      matcher: "m",
    });
    expect(planRouteOrder(plan.entries, order).changed).toBe(false);
  });
});
