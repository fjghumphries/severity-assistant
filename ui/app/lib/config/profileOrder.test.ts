import type { RoleRegistry } from "../types/registry";
import {
  moveProfile,
  orderedProfileIds,
  ordinal,
  routeOrderIds,
} from "./profileOrder";

const profile = (id: string) => ({
  id,
  name: id,
  pipelineCustomId: `pipeline_${id}`,
  routeMatcher: `matchesValue(x, "${id}")`,
  defaultSeverity: { mode: "leave" as const },
});

const registry = (over: Partial<RoleRegistry> = {}): RoleRegistry => ({
  maxConditionsPerRule: 4,
  roles: [],
  defaultSeverity: { mode: "leave" },
  routeMatcher: "true",
  pipelineCustomId: "pipeline_default",
  profiles: [profile("a"), profile("b"), profile("c")],
  ...over,
});

describe("orderedProfileIds", () => {
  it("is the listing order when nothing is stored (default first)", () => {
    expect(orderedProfileIds(registry())).toEqual(["default", "a", "b", "c"]);
  });

  it("follows the stored order and puts profiles it does not list last", () => {
    expect(orderedProfileIds(registry({ profileOrder: ["c", "a"] }))).toEqual([
      "c",
      "a",
      "default",
      "b",
    ]);
  });

  it("ignores ids of removed profiles and duplicates", () => {
    expect(
      orderedProfileIds(registry({ profileOrder: ["gone", "b", "b", "a"] })),
    ).toEqual(["b", "a", "default", "c"]);
  });

  it("always puts the catch-all last, even if it was listed", () => {
    expect(
      orderedProfileIds(
        registry({ catchAllProfileId: "a", profileOrder: ["a", "c", "b"] }),
      ),
    ).toEqual(["c", "b", "default", "a"]);
  });

  it("skips a removed default profile", () => {
    expect(
      orderedProfileIds(registry({ defaultProfileRemoved: true })),
    ).toEqual(["a", "b", "c"]);
  });
});

describe("moveProfile", () => {
  it("swaps with the neighbour and returns the full order without the catch-all", () => {
    expect(moveProfile(registry({ catchAllProfileId: "c" }), "b", -1)).toEqual([
      "default",
      "b",
      "a",
    ]);
    expect(moveProfile(registry(), "default", 1)).toEqual([
      "a",
      "default",
      "b",
      "c",
    ]);
  });

  it("cannot move past either end, move the catch-all, or move an unknown id", () => {
    expect(moveProfile(registry(), "default", -1)).toBeNull();
    expect(moveProfile(registry(), "c", 1)).toBeNull();
    expect(
      moveProfile(registry({ catchAllProfileId: "c" }), "c", -1),
    ).toBeNull();
    expect(
      moveProfile(registry({ catchAllProfileId: "c" }), "b", 1),
    ).toBeNull();
    expect(moveProfile(registry(), "nope", 1)).toBeNull();
  });
});

describe("ordinal", () => {
  it.each([
    [1, "1st"],
    [2, "2nd"],
    [3, "3rd"],
    [4, "4th"],
    [11, "11th"],
    [12, "12th"],
    [13, "13th"],
    [21, "21st"],
    [22, "22nd"],
    [101, "101st"],
    [111, "111th"],
  ])("%i is %s", (n, text) => {
    expect(ordinal(n)).toBe(text);
  });
});

describe("routeOrderIds", () => {
  it("maps the profile order to the deployed pipelines' object ids, skipping undeployed ones", () => {
    const pipelines = new Map([
      ["pipeline_a", "obj-a"],
      ["pipeline_c", "obj-c"],
    ]);
    expect(
      routeOrderIds(registry({ profileOrder: ["c", "a"] }), pipelines),
    ).toEqual(["obj-c", "obj-a"]);
  });
});
