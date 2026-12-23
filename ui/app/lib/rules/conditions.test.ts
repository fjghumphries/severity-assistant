import { emptyRule, setConditions } from "../types/rule";
import {
  canAddCondition,
  emptyCondition,
  initialConditions,
  otherUsedRoles,
} from "./conditions";

describe("condition rows", () => {
  it("opens an add on one blank row, and an edit on the rule's own conditions", () => {
    expect(initialConditions(null)).toEqual([emptyCondition()]);
    expect(initialConditions(emptyRule())).toEqual([emptyCondition()]);
    const rule = setConditions(emptyRule(), [
      { role: "tier", value: "gold" },
      { role: "stage", value: "" },
    ]);
    expect(initialConditions(rule)).toEqual([
      { role: "tier", value: "gold" },
      { role: "stage", value: "" },
    ]);
  });

  it("lists the roles the other rows use", () => {
    const rows = [
      { role: "tier", value: "a" },
      { role: null, value: "" },
      { role: "stage", value: "b" },
    ];
    expect(otherUsedRoles(rows, 0)).toEqual(["stage"]);
    expect(otherUsedRoles(rows, 1)).toEqual(["tier", "stage"]);
  });

  it("allows another row only when all have a label and the maximum is not reached", () => {
    const one = [{ role: "tier", value: "" }];
    expect(canAddCondition(one, 2)).toBe(true);
    expect(canAddCondition(one, 1)).toBe(false);
    expect(canAddCondition([emptyCondition()], 4)).toBe(false);
  });
});
