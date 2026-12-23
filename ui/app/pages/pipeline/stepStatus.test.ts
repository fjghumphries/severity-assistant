import type { DeployPlan } from "../../lib/deploy/plan";
import { deployStatus, routeStatus } from "./stepStatus";

const plan = (o: Partial<DeployPlan>): DeployPlan =>
  ({ noChange: false, wordingOnly: false, ...o }) as DeployPlan;

describe("deployStatus", () => {
  it("is blocked first, whatever else is true", () => {
    expect(deployStatus(false, true, plan({ noChange: true }))).toEqual({
      label: "Blocked by rule errors",
      tone: "critical",
    });
  });

  it("says not created when nothing is live", () => {
    expect(deployStatus(true, false, plan({}))).toEqual({
      label: "Not created yet",
      tone: "warning",
    });
  });

  it("separates identical, wording-only and pending", () => {
    expect(deployStatus(true, true, plan({ noChange: true })).label).toBe(
      "Up to date",
    );
    expect(deployStatus(true, true, plan({ wordingOnly: true }))).toEqual({
      label: "Up to date (wording differs)",
      tone: "success",
    });
    expect(deployStatus(true, true, plan({})).label).toBe("Changes pending");
    expect(deployStatus(true, true, null).label).toBe("Changes pending");
  });
});

describe("routeStatus", () => {
  it("maps each route state, defaulting to not routed", () => {
    expect(routeStatus("live")).toEqual({ label: "Live", tone: "success" });
    expect(routeStatus("outdated").tone).toBe("warning");
    expect(routeStatus("shadowed").tone).toBe("critical");
    expect(routeStatus("disabled").label).toBe("Disabled");
    expect(routeStatus("absent").label).toBe("Not routed");
    expect(routeStatus(null).label).toBe("Not routed");
  });
});
