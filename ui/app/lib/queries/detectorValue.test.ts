import { enabledOf } from "./detectorValue";

describe("enabledOf", () => {
  it("reads the boolean", () => {
    expect(enabledOf({ enabled: true })).toBe(true);
    expect(enabledOf({ enabled: false })).toBe(false);
  });
  it("is null when the value does not say", () => {
    expect(enabledOf(undefined)).toBeNull();
    expect(enabledOf(null)).toBeNull();
    expect(enabledOf("x")).toBeNull();
    expect(enabledOf({})).toBeNull();
    expect(enabledOf({ enabled: "false" })).toBeNull();
  });
});
