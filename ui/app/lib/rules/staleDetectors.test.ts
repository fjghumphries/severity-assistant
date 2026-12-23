import { emptyRule, type Rule } from "../types/rule";
import {
  DETECTOR_NOT_FOUND,
  DETECTOR_UNKNOWN,
  detectorDisplayName,
  detectorIsDisabled,
  detectorStatus,
  disabledDetectorRules,
  indexDetectors,
  staleDetectorRules,
} from "./staleDetectors";

const detectors = [{ objectId: "d1", name: "CPU Custom" }];
const rule = (id: string | null, over: Partial<Rule> = {}): Rule => ({
  ...emptyRule(),
  rule_id: `r-${id ?? "none"}`,
  detector_id: id,
  event_name: id === null ? "CPU" : null,
  ...over,
});

describe("detector status", () => {
  it("finds, misses, and says unknown when the list could not be read", () => {
    expect(detectorStatus("d1", detectors, true)).toBe("found");
    expect(detectorStatus("gone", detectors, true)).toBe("missing");
    expect(detectorStatus("gone", [], false)).toBe("unknown");
    expect(detectorStatus("d1", [], false)).toBe("unknown");
  });

  it("never shows the raw id", () => {
    expect(detectorDisplayName("d1", detectors, true)).toBe("CPU Custom");
    expect(detectorDisplayName("vu9U3h…", detectors, true)).toBe(
      DETECTOR_NOT_FOUND,
    );
    expect(detectorDisplayName("vu9U3h…", [], false)).toBe(DETECTOR_UNKNOWN);
  });
});

describe("staleDetectorRules", () => {
  it("lists enabled detector rules whose detector is gone", () => {
    const rules = [
      rule("d1"),
      rule("gone"),
      rule("gone", { rule_id: "off", enabled: false }),
      rule(null),
    ];
    expect(
      staleDetectorRules(rules, detectors, true).map((r) => r.rule_id),
    ).toEqual(["r-gone"]);
  });

  it("marks nothing when the detectors could not be read", () => {
    expect(staleDetectorRules([rule("gone")], [], false)).toEqual([]);
  });

  it("an empty tenant with a readable list marks every detector rule", () => {
    expect(staleDetectorRules([rule("d1")], [], true)).toHaveLength(1);
  });
});

describe("disabled detectors", () => {
  const list = [
    { objectId: "on", name: "On", enabled: true },
    { objectId: "off", name: "Off", enabled: false },
    { objectId: "unk", name: "Unknown", enabled: null },
    { objectId: "none", name: "No flag" },
  ];

  it("is disabled only when read and explicitly switched off", () => {
    expect(detectorIsDisabled("off", list, true)).toBe(true);
    expect(detectorIsDisabled("on", list, true)).toBe(false);
    expect(detectorIsDisabled("unk", list, true)).toBe(false);
    expect(detectorIsDisabled("none", list, true)).toBe(false);
    expect(detectorIsDisabled("gone", list, true)).toBe(false);
  });

  it("never warns when the detectors could not be read or the list is empty", () => {
    expect(detectorIsDisabled("off", list, false)).toBe(false);
    expect(detectorIsDisabled("off", [], true)).toBe(false);
    expect(disabledDetectorRules([rule("off")], list, false)).toEqual([]);
    expect(disabledDetectorRules([rule("off")], [], true)).toEqual([]);
  });

  it("lists enabled rules on a disabled detector, not event rules, switched-off rules or deleted detectors", () => {
    const rules = [
      rule("off"),
      rule("off", { rule_id: "r-off-2", enabled: false }),
      rule("on"),
      rule("gone"),
      rule(null),
    ];
    expect(
      disabledDetectorRules(rules, list, true).map((r) => r.rule_id),
    ).toEqual(["r-off"]);
  });
});

describe("indexed detectors", () => {
  const list = [
    { objectId: "d1", name: "First", enabled: false },
    { objectId: "d1", name: "Duplicate", enabled: true },
    { objectId: "d2", name: "Other" },
  ];
  const index = indexDetectors(list);

  it("answers like the plain list, including the first entry for a repeated id", () => {
    for (const id of ["d1", "d2", "gone"]) {
      for (const readable of [true, false]) {
        expect(detectorStatus(id, index, readable)).toBe(
          detectorStatus(id, list, readable),
        );
        expect(detectorDisplayName(id, index, readable)).toBe(
          detectorDisplayName(id, list, readable),
        );
        expect(detectorIsDisabled(id, index, readable)).toBe(
          detectorIsDisabled(id, list, readable),
        );
      }
    }
    expect(detectorDisplayName("d1", index, true)).toBe("First");
    expect(detectorIsDisabled("d1", index, true)).toBe(true);
  });
});
