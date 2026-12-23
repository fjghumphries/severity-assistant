import { isNotFound } from "@dynatrace-sdk/client-state";

/**
 * How App State says "that key was never written".
 *
 * `isNotFound(errorDetails)` from the client-state SDK does not reliably match the error a missing
 * key surfaces (confirmed empirically: message "Unknown key: <key>", yet `isNotFound()` returned
 * false). Grail's State Service uses a stable "Unknown key: ..." message for exactly this case, so
 * that text is the primary signal and the SDK type guard the secondary one.
 */

/** For a hook's `error` + `errorDetails` (`useAppState`) or a caught SDK error. */
export function looksLikeMissingKey(
  message: string | undefined,
  errorDetails: unknown,
): boolean {
  if (message && /unknown key/i.test(message)) return true;
  return isNotFound(errorDetails);
}

/** For a caught error in a direct `stateClient` call: also accepts a plain "not found" message. */
export const isMissingKey = (e: unknown): boolean =>
  /unknown key|not found/i.test((e as Error)?.message ?? "");
