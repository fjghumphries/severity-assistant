import { buildFinalCombinerProcessor } from "./processors";

const script = (mode: "leave" | "set" | "flag") =>
  buildFinalCombinerProcessor(
    mode === "leave" ? { mode } : { mode, value: "3" },
  ).dql?.script ?? "";

describe("severity is written as a number", () => {
  it("converts the rule result with toLong before writing", () => {
    for (const mode of ["leave", "set", "flag"] as const) {
      expect(script(mode)).toContain(
        "dt.temp.sev_final = toLong(coalesce(dt.temp.sev_exception, dt.temp.sev_default))",
      );
    }
  });

  it("writes the fixed fallback as a number too", () => {
    expect(script("set")).toContain(
      'event.severity = coalesce(dt.temp.sev_final, toLong("3"))',
    );
    expect(script("flag")).toContain('toLong("3")');
  });

  it("leave mode keeps an untouched event's own value", () => {
    expect(script("leave")).toContain(
      "event.severity = if(isNull(dt.temp.sev_final), event.severity, else: dt.temp.sev_final)",
    );
  });
});
