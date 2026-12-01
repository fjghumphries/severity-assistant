import { describeMatcher, labelsFromRoles } from "./matcherText";

const labels = {
  "primary_tags.bu": "Business Unit",
  "primary_tags.stage": "Stage",
};

describe("describeMatcher", () => {
  it("reads the simple cases", () => {
    expect(describeMatcher("true")).toBe("Every event");
    expect(describeMatcher("")).toBeNull();
    expect(
      describeMatcher('matchesValue(primary_tags.bu, "trading")', labels),
    ).toBe("Business Unit is trading");
  });

  it("uses the label's name, else the field", () => {
    expect(describeMatcher('matchesValue(sa.optin, "true")', labels)).toBe(
      "sa.optin is true",
    );
    expect(describeMatcher('matchesValue(event.name, "CPU*")')).toBe(
      "Event name matches CPU*",
    );
  });

  it("reads several values, set / not set and comparisons", () => {
    expect(
      describeMatcher(
        'matchesValue(primary_tags.stage, "prod", "preprod")',
        labels,
      ),
    ).toBe("Stage is prod or preprod");
    expect(describeMatcher("isNull(primary_tags.bu)", labels)).toBe(
      "Business Unit is not set",
    );
    expect(describeMatcher("isNotNull(primary_tags.bu)", labels)).toBe(
      "Business Unit is set",
    );
    expect(describeMatcher('primary_tags.stage != "dev"', labels)).toBe(
      "Stage is not dev",
    );
  });

  it("combines with and / or / not, bracketing compounds", () => {
    expect(
      describeMatcher(
        'matchesValue(primary_tags.bu, "a") and matchesValue(primary_tags.stage, "prod")',
        labels,
      ),
    ).toBe("Business Unit is a and Stage is prod");
    expect(
      describeMatcher(
        '(matchesValue(primary_tags.bu, "a") or matchesValue(primary_tags.bu, "b")) and not matchesValue(primary_tags.stage, "dev")',
        labels,
      ),
    ).toBe("(Business Unit is a or Business Unit is b) and not (Stage is dev)");
  });

  it("returns null for anything it cannot read, so the raw matcher is shown", () => {
    expect(describeMatcher("someUnknown(x)")).toBeNull();
    expect(describeMatcher('matchesValue(x, "unterminated')).toBeNull();
    expect(describeMatcher("a b c")).toBeNull();
  });
});

describe("labelsFromRoles", () => {
  it("maps enabled labels with a field", () => {
    expect(
      labelsFromRoles([
        { field: "primary_tags.bu", label: "Business Unit", enabled: true },
        { field: "x", label: "Off", enabled: false },
        { field: "", label: "Empty", enabled: true },
      ]),
    ).toEqual({ "primary_tags.bu": "Business Unit" });
  });
});
