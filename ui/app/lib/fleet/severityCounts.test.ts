import { severityCounts } from "./severityCounts";
import { emptyRule, type Rule } from "../types/rule";

const rule = (over: Partial<Rule>): Rule => ({ ...emptyRule(), ...over });

describe("severityCounts", () => {
  it("is all zero without rules", () => {
    const c = severityCounts([]);
    expect(c.total).toBe(0);
    expect(c.byValue).toBe(0);
    expect(Object.values(c.bySeverity).every((n) => n === 0)).toBe(true);
  });

  it("counts fixed severities per level", () => {
    const c = severityCounts([
      rule({ severity: "1" }),
      rule({ severity: "3" }),
      rule({ severity: "3" }),
    ]);
    expect(c.bySeverity["1"]).toBe(1);
    expect(c.bySeverity["3"]).toBe(2);
    expect(c.total).toBe(3);
  });

  it("counts a rule without its own severity as by value", () => {
    const c = severityCounts([rule({ severity: null })]);
    expect(c.byValue).toBe(1);
    expect(c.total).toBe(1);
  });
});
