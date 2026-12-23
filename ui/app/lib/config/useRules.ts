import { useRef } from "react";
import { useAppState, useSetAppState } from "@dynatrace-sdk/react-hooks";
import { Rule } from "../types/rule";
import { looksLikeMissingKey } from "./appStateErrors";
import { useProfileId } from "./ProfileContext";
import { rulesKeyFor } from "./profiles";
import { normalizeRuleRecord } from "./rulesSerialization";
import { notifyStateChanged, useRefetchOnStateChange } from "./stateEvents";

/**
 * Reads the rule set from the App State Service. Returns an empty array (not an error) when
 * nothing has been saved yet (the profile has no rules).
 */
export function useRules() {
  // Rules are stored per profile; the default profile keeps the original key.
  const profileId = useProfileId();
  const { data, error, errorDetails, isSuccess, isError, refetch } =
    useAppState({
      key: rulesKeyFor(profileId),
    });
  useRefetchOnStateChange(rulesKeyFor(profileId), refetch);

  let rules: Rule[] | null = null;
  let parseError: string | null = null;
  if (data?.value) {
    try {
      const parsed = JSON.parse(data.value) as unknown[];
      rules = parsed.map((record) =>
        normalizeRuleRecord(record as Record<string, unknown>),
      );
    } catch {
      parseError = "Stored rules are not valid JSON.";
    }
  }

  // While a refetch is in flight `data` can be undefined for a moment. Returning [] then would empty
  // the whole rules table on every toggle, move and delete and refill it a beat later (the "screen
  // refreshes completely" flash). Keep the last good rules for this key until new ones arrive.
  const lastGood = useRef<{ key: string; rules: Rule[] } | null>(null);
  const key = rulesKeyFor(profileId);
  if (rules !== null) lastGood.current = { key, rules };
  const shown =
    rules ??
    (lastGood.current?.key === key && !isError ? lastGood.current.rules : null);

  const notFound = isError && looksLikeMissingKey(error?.message, errorDetails);

  // Same "settled" pattern as useRegistry.ts: useAppState's isLoading does not reliably flip
  // false on a 404 (docs/11-known-gotchas.md), so gate on isSuccess || isError instead.
  const settled = isSuccess || isError;

  return {
    rules: shown ?? [],
    exists: shown !== null,
    isLoading: !settled,
    isError: isError && !notFound,
    error: parseError ?? error?.message,
    refetch,
  };
}

/** Writes the full rule set, replacing whatever was stored. Callers must run `validateRule`/
 * `findDuplicateRules` first -- this hook trusts its input. */
export function useSaveRules() {
  const { execute } = useSetAppState();
  const profileId = useProfileId();

  return async (rules: Rule[]) => {
    await execute({
      key: rulesKeyFor(profileId),
      body: { value: JSON.stringify(rules) },
    });
    notifyStateChanged(rulesKeyFor(profileId));
  };
}
