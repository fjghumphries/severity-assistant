import {
  byOrder,
  emptyRule,
  getConditions,
  isException,
  setConditions,
} from "./rule";

describe("rule helpers", () => {
  it("calls a rule an exception when any condition slot has a role", () => {
    expect(isException(emptyRule())).toBe(false);
    for (const slot of [1, 2, 3, 4] as const) {
      const rule = { ...emptyRule(), [`md${slot}_role`]: "tier" };
      expect(isException(rule)).toBe(true);
    }
    // A blank value is still a condition ("not set"); only the role decides.
    expect(
      isException(setConditions(emptyRule(), [{ role: "tier", value: "" }])),
    ).toBe(true);
  });

  it("agrees with the condition list it replaced", () => {
    const rules = [
      emptyRule(),
      setConditions(emptyRule(), [{ role: "a", value: "x" }]),
      setConditions(emptyRule(), [
        { role: null, value: "" },
        { role: "b", value: "y" },
      ]),
    ];
    for (const r of rules) {
      expect(isException(r)).toBe(
        getConditions(r).some((c) => c.role !== null),
      );
    }
  });

  it("sorts by order, a missing order counting as 0", () => {
    const at = (order: number | null) => ({ ...emptyRule(), order });
    const sorted = [at(2), at(null), at(1)].sort(byOrder).map((r) => r.order);
    expect(sorted).toEqual([null, 1, 2]);
  });
});
