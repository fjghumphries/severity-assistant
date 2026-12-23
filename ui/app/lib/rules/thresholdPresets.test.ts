import { boundsProblem } from "./bounds";
import {
  CUSTOM_PATTERN_ID,
  THRESHOLD_PATTERN_PRESETS,
  findPresetForPattern,
  presetById,
} from "./thresholdPresets";

describe("threshold presets", () => {
  it("are usable as shipped: unique ids, the sa_v capture, valid bounds", () => {
    const ids = THRESHOLD_PATTERN_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(CUSTOM_PATTERN_ID);
    for (const p of THRESHOLD_PATTERN_PRESETS) {
      expect(p.pattern).toContain("INT:sa_v");
      expect(boundsProblem(p.defaultBounds.join(","))).toBeNull();
    }
  });

  it("finds a preset by id and by its verbatim pattern", () => {
    const p = THRESHOLD_PATTERN_PRESETS[0];
    expect(presetById(p.id)).toBe(p);
    expect(presetById("nope")).toBeUndefined();
    expect(findPresetForPattern(p.pattern)).toBe(p.id);
  });

  it("falls back to custom for anything else", () => {
    expect(findPresetForPattern(null)).toBe(CUSTOM_PATTERN_ID);
    expect(findPresetForPattern("")).toBe(CUSTOM_PATTERN_ID);
    expect(findPresetForPattern("DATA 'x 'INT:sa_v")).toBe(CUSTOM_PATTERN_ID);
  });
});
