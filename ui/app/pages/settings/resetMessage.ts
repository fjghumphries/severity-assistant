import type { ResetOutcome } from "../../lib/config/appReset";
import type { StatusMessage } from "../../components/StatusLine";

/** The sentence shown when uninstalling one pipeline stopped a reset before any setting was touched. */
export function resetBlockedMessage(
  name: string,
  error: string,
  removed: string[],
): StatusMessage {
  return {
    ok: false,
    text: `Nothing was reset. Uninstalling "${name}" failed: ${error}. ${
      removed.length > 0
        ? `Already removed: ${removed.join(", ")}.`
        : "Nothing was removed."
    } Fix that or untick the option, then try again.`,
  };
}

/** What the reset did, for the line under the button. `removed` are the pipelines uninstalled first. */
export function resetMessage(
  outcome: ResetOutcome,
  removed: string[],
): StatusMessage {
  if (outcome.failed.length > 0) {
    return {
      ok: false,
      text: `Reset incomplete: ${outcome.failed.length} of ${
        outcome.failed.length + outcome.deleted.length + outcome.cleared.length
      } settings could not be removed (${outcome.failed[0].message}).`,
    };
  }
  return {
    ok: true,
    text:
      outcome.cleared.length > 0
        ? "Settings emptied. Deleting the keys outright needs the state:app-states:delete permission -- restart the dev server to grant it. Reload the app to start fresh."
        : `Every setting and rule set has been deleted${
            removed.length > 0
              ? `, and ${removed.length} pipeline${removed.length === 1 ? "" : "s"} and ${removed.length === 1 ? "its route" : "their routes"} removed from the tenant`
              : ""
          }. Reload the app to start fresh.`,
  };
}
