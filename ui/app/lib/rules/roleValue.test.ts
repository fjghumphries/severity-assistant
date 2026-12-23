import { roleValueMatches } from "./roleValue";

describe("roleValueMatches", () => {
  test("ignores case, like the pipeline's matchesValue", () => {
    expect(roleValueMatches("Prod", "prod")).toBe(true);
    expect(roleValueMatches("prod", "PROD")).toBe(true);
    expect(roleValueMatches("prod", "dev")).toBe(false);
  });

  test("a trailing space is a different value", () => {
    expect(roleValueMatches("prod ", "prod")).toBe(false);
  });

  test('"" (not set) matches only an event with no value', () => {
    expect(roleValueMatches(null, "")).toBe(true);
    expect(roleValueMatches(undefined, null)).toBe(true);
    expect(roleValueMatches("", "")).toBe(true);
    expect(roleValueMatches("prod", "")).toBe(false);
  });

  test("a wanted value never matches an unset one", () => {
    expect(roleValueMatches(null, "prod")).toBe(false);
    expect(roleValueMatches("", "prod")).toBe(false);
  });
});
