import {
  describeOverlap,
  findOverlaps,
  patternsIntersect,
  patternWithin,
  singleValuedFieldsOf,
  type OverlapProfile,
} from "./matcherOverlap";

const single = singleValuedFieldsOf([
  { field: "primary_tags.bu", enabled: true, cardinality: "single" },
  { field: "primary_tags.stage", enabled: true, cardinality: "single" },
  { field: "k8s.labels", enabled: true, cardinality: "multi" },
]);

const p = (id: string, matcher: string): OverlapProfile => ({
  id,
  name: id,
  matcher,
});
const bu = (v: string) => `matchesValue(primary_tags.bu, "${v}")`;

const kinds = (profiles: OverlapProfile[]) =>
  findOverlaps(profiles, single).map(
    (f) => `${f.earlier.id}>${f.later.id}:${f.kind}${f.analysed ? "" : "?"}`,
  );

describe("patternsIntersect", () => {
  it.each([
    ["a", "a", true],
    ["a", "b", false],
    ["a*", "ab", true],
    ["a*", "b*", false],
    ["a*", "*b", true],
    ["*a", "*b", false],
    ["*x*", "abc", false],
    ["*b*", "abc", true],
    ["*", "anything", true],
    ["ab*", "a*c", true],
  ])("%s vs %s is %s", (a, b, expected) => {
    expect(patternsIntersect(a, b)).toBe(expected);
  });
});

describe("patternWithin", () => {
  it.each([
    ["ab", "a*", true],
    ["a*", "a*", true],
    ["ab*", "a*", true],
    ["a*", "ab*", false],
    ["abc", "*b*", true],
    ["abc", "x*", false],
    ["a", "*", true],
    ["a*", "a", false],
  ])("%s within %s is %s", (inner, outer, expected) => {
    expect(patternWithin(inner, outer)).toBe(expected);
  });
});

describe("findOverlaps", () => {
  it("finds nothing for different values of one single-valued label", () => {
    expect(kinds([p("a", bu("trading")), p("b", bu("retail"))])).toEqual([]);
  });

  it("matches values without caring about case", () => {
    expect(kinds([p("a", bu("Trading")), p("b", bu("trading"))])).toEqual([
      "a>b:shadowed",
    ]);
  });

  it("says a wildcard value may overlap an exact one it contains", () => {
    expect(
      kinds([p("a", bu("trad*")), p("b", bu("trading")), p("c", bu("retail"))]),
    ).toEqual(["a>b:shadowed"]);
  });

  it("says matchers on different fields may overlap", () => {
    expect(
      kinds([
        p("a", bu("trading")),
        p("b", `matchesValue(primary_tags.stage, "prod")`),
      ]),
    ).toEqual(["a>b:may-overlap"]);
  });

  it("says two values of a multi-valued field may overlap, since an event can hold both", () => {
    expect(
      kinds([
        p("a", `matchesValue(k8s.labels, "x")`),
        p("b", `matchesValue(k8s.labels, "y")`),
      ]),
    ).toEqual(["a>b:may-overlap"]);
    // The same two values on a field not known to be single-valued behave the same.
    expect(
      kinds([
        p("a", `matchesValue(other.field, "x")`),
        p("b", `matchesValue(other.field, "y")`),
      ]),
    ).toEqual(["a>b:may-overlap"]);
  });

  it("says a profile that takes every event shadows everything after it", () => {
    expect(kinds([p("a", "true"), p("b", bu("trading"))])).toEqual([
      "a>b:shadowed",
    ]);
  });

  it("calls a narrower later matcher shadowed, and a narrower earlier one a plain overlap", () => {
    const both = `${bu("trading")} and matchesValue(primary_tags.stage, "prod")`;
    expect(kinds([p("a", bu("trading")), p("b", both)])).toEqual([
      "a>b:shadowed",
    ]);
    expect(kinds([p("a", both), p("b", bu("trading"))])).toEqual([
      "a>b:may-overlap",
    ]);
  });

  it("reads or, and and not", () => {
    expect(
      kinds([
        p("a", `${bu("trading")} or ${bu("retail")}`),
        p("b", bu("retail")),
        p("c", bu("energy")),
      ]),
    ).toEqual(["a>b:shadowed"]);
    expect(
      kinds([p("a", bu("trading")), p("b", `not ${bu("trading")}`)]),
    ).toEqual([]);
    expect(
      kinds([
        p("a", `not matchesValue(primary_tags.bu, "tr*")`),
        p("b", bu("trading")),
      ]),
    ).toEqual([]);
  });

  it("treats isNull and isNotNull on one field as disjoint", () => {
    expect(
      kinds([
        p("a", "isNull(primary_tags.bu)"),
        p("b", "isNotNull(primary_tags.bu)"),
      ]),
    ).toEqual([]);
    expect(
      kinds([p("a", "isNull(primary_tags.bu)"), p("b", bu("trading"))]),
    ).toEqual([]);
  });

  it("reads == and !=", () => {
    expect(
      kinds([
        p("a", `primary_tags.bu == "trading"`),
        p("b", `primary_tags.bu == "retail"`),
        p("c", `primary_tags.bu != "trading"`),
      ]),
    ).toEqual(["b>c:may-overlap"]);
    expect(
      kinds([
        p("c", `primary_tags.bu != "trading"`),
        p("b", `primary_tags.bu == "retail"`),
      ]),
    ).toEqual(["c>b:shadowed"]);
  });

  it("says may overlap, not analysed, for a matcher it cannot read", () => {
    expect(
      kinds([p("a", "someFunction(x) > 3"), p("b", bu("trading"))]),
    ).toEqual(["a>b:may-overlap?"]);
  });

  it("skips a profile with no matcher yet", () => {
    expect(kinds([p("a", ""), p("b", bu("trading"))])).toEqual([]);
  });

  it("lists every pair, earlier first", () => {
    expect(
      kinds([
        p("a", `matchesValue(primary_tags.stage, "prod")`),
        p("b", bu("trading")),
        p("c", `matchesValue(primary_tags.stage, "dev")`),
      ]),
    ).toEqual(["a>b:may-overlap", "b>c:may-overlap"]);
  });

  it("gives up on a matcher that expands to too many alternatives, and says may overlap", () => {
    const wide = Array.from(
      { length: 8 },
      (_, i) => `(${bu(`v${i}a`)} or ${bu(`v${i}b`)})`,
    ).join(" and ");
    expect(kinds([p("a", wide), p("b", bu("other"))])).toEqual([
      "a>b:may-overlap?",
    ]);
  });
});

describe("describeOverlap", () => {
  const [shadowed] = findOverlaps(
    [p("Trading", "true"), p("Retail", bu("retail"))],
    single,
  );
  const [overlap] = findOverlaps(
    [
      p("Trading", bu("trading")),
      p("Prod", `matchesValue(primary_tags.stage, "prod")`),
    ],
    single,
  );

  it("names who wins", () => {
    expect(describeOverlap(shadowed)).toContain('"Retail" gets no events');
    expect(describeOverlap(shadowed)).toContain('"Trading" comes first');
    expect(describeOverlap(overlap)).toContain('"Trading" is first');
  });
});
