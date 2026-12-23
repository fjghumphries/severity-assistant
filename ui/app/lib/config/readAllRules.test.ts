import { readAllRulesChecked, readProfileRulesChecked } from "./readAllRules";
import { emptyRegistry } from "../types/registry";
import { newProfile, rulesKeyFor } from "./profiles";

const getAppState = jest.fn();
jest.mock("@dynatrace-sdk/client-state", () => ({
  stateClient: { getAppState: (a: unknown) => getAppState(a) },
}));

const registry = (() => {
  const r = emptyRegistry();
  return { ...r, profiles: [newProfile("Second", r)] };
})();
const secondId = registry.profiles[0].id;

beforeEach(() => getAppState.mockReset());

describe("readProfileRulesChecked", () => {
  it("reads only the asked profile's key", async () => {
    getAppState.mockResolvedValue({ value: "[]" });
    const read = await readProfileRulesChecked(registry, secondId);
    expect(read).toMatchObject({
      profileId: secondId,
      rules: [],
      failed: false,
    });
    expect(getAppState).toHaveBeenCalledTimes(1);
    expect(getAppState).toHaveBeenCalledWith({ key: rulesKeyFor(secondId) });
  });

  it("returns null, without reading, for an unknown profile", async () => {
    expect(await readProfileRulesChecked(registry, "nope")).toBeNull();
    expect(getAppState).not.toHaveBeenCalled();
  });

  it("flags a failed read instead of reporting no rules", async () => {
    getAppState.mockRejectedValue(new Error("boom"));
    const read = await readProfileRulesChecked(registry, secondId);
    expect(read?.failed).toBe(true);
  });
});

describe("readAllRulesChecked", () => {
  it("reads every profile", async () => {
    getAppState.mockResolvedValue({ value: "[]" });
    const all = await readAllRulesChecked(registry);
    expect(all.map((p) => p.profileId)).toContain(secondId);
    expect(getAppState).toHaveBeenCalledTimes(all.length);
  });
});
