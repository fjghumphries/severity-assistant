import { emptyRule, type Rule } from "../types/rule";
import {
  DETECTOR_NOT_FOUND,
  DETECTOR_UNKNOWN,
  detectorDisplayName,
  detectorStatus,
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
