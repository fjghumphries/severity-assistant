import { routeSwitchState } from "./routeSwitch";
import type { RouteStateName } from "./routing";

const base = { deployed: true, upToDate: true, writable: true };
const state = (route: RouteStateName | null, over: Partial<typeof base> = {}) =>
  routeSwitchState({ route, ...base, ...over });

describe("routeSwitchState", () => {
  it("shows what the tenant says, and cannot be used before the route is read", () => {
    expect(state(null)).toEqual({
      live: false,
      canTurnLive: false,
      canTurnOff: false,
      reason: "Reading the route...",
    });
  });

  it("an enabled route is Live, even when shadowed or out of date, and can be turned off", () => {
    for (const r of ["live", "outdated", "shadowed"] as const) {
      expect(state(r)).toMatchObject({
        live: true,
        canTurnOff: true,
        canTurnLive: false,
        reason: null,
      });
    }
  });

  it("a missing or disabled route is Off and can be turned Live when deployed and up to date", () => {
    for (const r of ["absent", "disabled"] as const) {
      expect(state(r)).toMatchObject({
        live: false,
        canTurnLive: true,
        canTurnOff: false,
        reason: null,
      });
    }
  });

  it("will not turn Live without a deployed, current pipeline", () => {
    expect(state("absent", { deployed: false }).reason).toMatch(/Publish/);
    expect(state("absent", { deployed: false }).canTurnLive).toBe(false);
    expect(state("disabled", { upToDate: false }).reason).toMatch(
      /does not match/,
    );
    expect(state("disabled", { upToDate: false }).canTurnLive).toBe(false);
  });

  it("without write access it only shows the state", () => {
    expect(state("live", { writable: false })).toMatchObject({
      live: true,
      canTurnOff: false,
      canTurnLive: false,
    });
    expect(state("absent", { writable: false }).reason).toMatch(
      /cannot change/,
    );
  });

  it("can always be turned off when on, even if the pipeline is stale", () => {
    expect(state("live", { upToDate: false }).canTurnOff).toBe(true);
  });
});
