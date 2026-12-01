import {
  eventNameMatches,
  eventTargetKey,
  matchOf,
  targetText,
  wildcardOf,
} from "./eventNameMatch";

const NAME = "CPU Custom Alert detected on tomcat-frontend01 :dev-bu1-bronze";

describe("eventNameMatches", () => {
  it("exact is case-sensitive equality", () => {
    expect(eventNameMatches("exact", NAME, NAME)).toBe(true);
    expect(eventNameMatches("exact", NAME.toLowerCase(), NAME)).toBe(false);
    expect(eventNameMatches("exact", "CPU", NAME)).toBe(false);
  });

  it("starts with and contains ignore case, like the wildcard matcher", () => {
    expect(
      eventNameMatches("startsWith", "cpu custom alert detected on ", NAME),
    ).toBe(true);
    expect(eventNameMatches("startsWith", "frontend01", NAME)).toBe(false);
    expect(eventNameMatches("contains", "TOMCAT-FRONTEND01", NAME)).toBe(true);
    expect(eventNameMatches("contains", "backend", NAME)).toBe(false);
  });
});

describe("target text and keys", () => {
  it("writes wildcards for patterns only", () => {
    expect(targetText("exact", "A")).toBe("A");
    expect(targetText("startsWith", "A")).toBe("A*");
    expect(targetText("contains", "A")).toBe("*A*");
    expect(wildcardOf("exact", "A")).toBeNull();
    expect(wildcardOf("contains", "A")).toBe("*A*");
  });

  it("keeps the old key for exact rules and separates patterns", () => {
    expect(eventTargetKey({ event_name: "X", event_name_match: null })).toBe(
      "event:X",
    );
    expect(
      eventTargetKey({ event_name: "X", event_name_match: "startsWith" }),
    ).toBe("event:startsWith:X");
    expect(matchOf({ event_name_match: null })).toBe("exact");
  });
});
