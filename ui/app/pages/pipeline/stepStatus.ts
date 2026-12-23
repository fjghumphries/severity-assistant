import type { StepState } from "../../components/StepRow";
import { isInSync, type DeployPlan } from "../../lib/deploy/plan";
import type { RouteStateName } from "../../lib/deploy/routing";

/** The chip on the "Publish the pipeline" step. */
export function deployStatus(
  compiledOk: boolean,
  hasLive: boolean,
  plan: DeployPlan | null,
): StepState {
  if (!compiledOk) return { label: "Blocked by rule errors", tone: "critical" };
  if (!hasLive) return { label: "Not created yet", tone: "warning" };
  if (isInSync(plan))
    return {
      label: plan?.wordingOnly ? "Up to date (wording differs)" : "Up to date",
      tone: "success",
    };
  return { label: "Changes pending", tone: "warning" };
}

/** The chip on the "Send events to it (route)" step; `null` = not read yet, shown as not routed. */
export function routeStatus(state: RouteStateName | null): StepState {
  switch (state) {
    case "live":
      return { label: "Live", tone: "success" };
    case "outdated":
      return { label: "Route out of date", tone: "warning" };
    case "shadowed":
      return { label: "Shadowed", tone: "critical" };
    case "disabled":
      return { label: "Disabled", tone: "neutral" };
    default:
      return { label: "Not routed", tone: "neutral" };
  }
}
