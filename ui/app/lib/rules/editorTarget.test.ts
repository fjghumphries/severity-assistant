import { emptyRule, setConditions, type Rule } from "../types/rule";
import { initialTarget, lastUsedMatchMode } from "./editorTarget";

let n = 0;
const rule = (over: Partial<Rule>): Rule => ({
  ...emptyRule(),
  rule_id: `r_t_${n++}`,
  name: "R",
  ...over,
});
const exception = (over: Partial<Rule>): Rule =>
  setConditions(rule({ order: 0, ...over }), [
    { role: "business_unit", value: "A" },
  ]);

describe("initialTarget", () => {
  it("a detector row opens on its detector, fixed", () => {
    const t = initialTarget(
      { editing: null, target: { detectorId: "det-1" } },
      [],
      "exception",
    );
    expect(t).toMatchObject({
      matchMode: "detector",
      detectorId: "det-1",
      eventName: "",
      fixed: true,
    });
  });

  it("an event row opens on its event and match type, fixed", () => {
    const t = initialTarget(
      {
        editing: null,
        target: { eventName: "CPU ", eventNameMatch: "startsWith" },
      },
      [],
      "exception",
    );
    expect(t).toMatchObject({
      matchMode: "event",
      eventName: "CPU ",
      eventNameMatch: "startsWith",
      detectorId: null,
      fixed: true,
    });
  });

  it("editing a detector rule or an event rule keeps its own type, not fixed", () => {
    const det = rule({ detector_id: "d", event_name: null });
    const evt = rule({ event_name: "E" });
    expect(
      initialTarget({ editing: det, target: undefined }, [], "default"),
    ).toMatchObject({ matchMode: "detector", detectorId: "d", fixed: false });
    expect(
      initialTarget({ editing: evt, target: undefined }, [], "default"),
    ).toMatchObject({ matchMode: "event", eventName: "E", fixed: false });
  });

  it("a blank add is not fixed and starts on the last-used type", () => {
    const rules = [
      exception({ event_name: "E", updated_at: "2026-01-01T00:00:00Z" }),
      exception({
        detector_id: "d",
        event_name: null,
        updated_at: "2026-02-01T00:00:00Z",
      }),
    ];
    const t = initialTarget({ editing: null }, rules, "exception");
    expect(t.fixed).toBe(false);
    expect(t.matchMode).toBe("detector");
  });
});

describe("lastUsedMatchMode", () => {
  it("is the event name with nothing to go on", () => {
    expect(lastUsedMatchMode([], "exception")).toBe("event");
  });

  it("looks only at rules of the same kind", () => {
    const rules = [
      rule({ detector_id: "d", event_name: null, updated_at: "2026-03-01" }),
      exception({ event_name: "E", updated_at: "2026-01-01" }),
    ];
    expect(lastUsedMatchMode(rules, "exception")).toBe("event");
    expect(lastUsedMatchMode(rules, "default")).toBe("detector");
  });

  it("ignores target-less exceptions", () => {
    const rules = [
      exception({
        event_name: null,
        detector_id: null,
        updated_at: "2026-09-01",
      }),
      exception({
        detector_id: "d",
        event_name: null,
        updated_at: "2026-01-01",
      }),
    ];
    expect(lastUsedMatchMode(rules, "exception")).toBe("detector");
  });
});
