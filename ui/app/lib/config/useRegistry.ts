import { useAppState, useSetAppState } from "@dynatrace-sdk/react-hooks";
import { isNotFound, stateClient } from "@dynatrace-sdk/client-state";
import {
  derivedMaxConditions,
  emptyRegistry,
  withRegistryDefaults,
  Profile,
  RoleRegistry,
} from "../types/registry";
import { listProfiles } from "./profiles";
import { notifyStateChanged, useRefetchOnStateChange } from "./stateEvents";

/**
 * `isNotFound(errorDetails)` from the client-state SDK does not reliably match the error
 * this hook actually surfaces for a missing key (confirmed empirically: rawIsError=true,
 * message="Unknown key: <key>", yet isNotFound() returned false). Grail's State Service uses
 * a stable "Unknown key: ..." message for exactly this case, so match on that as the primary
 * signal and keep the SDK type-guard as a secondary check.
 */
function looksLikeMissingKey(
  message: string | undefined,
  errorDetails: unknown,
): boolean {
  if (message && /unknown key/i.test(message)) return true;
  return isNotFound(errorDetails);
}

/** App-wide (cross-user) state key holding the serialized role registry. */
export const REGISTRY_STATE_KEY = "severity-assistant.role-registry.v1";

/**
 * Reads the role registry from the App State Service. Returns `emptyRegistry()` (not an
 * error) when nothing has been saved yet -- this is the expected first-run state, handled by
 * the Initialise flow rather than treated as a failure. A malformed stored value (should not
 * happen outside manual tampering) is also treated as absent rather than crashing the app.
 */
export function useRegistry() {
  const { data, error, errorDetails, isSuccess, isError, refetch } =
    useAppState({
      key: REGISTRY_STATE_KEY,
    });
  useRefetchOnStateChange(REGISTRY_STATE_KEY, refetch);

  let registry: RoleRegistry | null = null;
  let parseError: string | null = null;
  if (data?.value) {
    try {
      registry = withRegistryDefaults(
        JSON.parse(data.value) as Partial<RoleRegistry>,
      );
    } catch {
      parseError = "Stored role registry is not valid JSON.";
    }
  }

  const notFound = isError && looksLikeMissingKey(error?.message, errorDetails);

  // `isLoading` on this hook has been observed to stay true after a 404 resolves (it does not
  // reliably flip false on error, unlike the discriminated-union shape `useDql` returns) --
  // so treat the request as settled once we have EITHER a success OR any error, rather than
  // trusting the raw isLoading flag. Otherwise a permanent 404 (e.g. first run, before the
  // registry has ever been saved) leaves the UI stuck on a loading spinner forever.
  const settled = isSuccess || isError;

  return {
    registry: registry ?? (notFound ? emptyRegistry() : null),
    exists: registry !== null,
    isLoading: !settled,
    isError: isError && !notFound,
    error: parseError ?? error?.message,
    refetch,
  };
}

/** The registry as currently stored (not the possibly stale copy a screen loaded earlier). */
async function readStoredRegistry(): Promise<RoleRegistry | null> {
  try {
    const stored = await stateClient.getAppState({ key: REGISTRY_STATE_KEY });
    return stored.value
      ? withRegistryDefaults(JSON.parse(stored.value) as Partial<RoleRegistry>)
      : null;
  } catch (e) {
    if (looksLikeMissingKey((e as Error).message, e)) return null;
    throw e;
  }
}

/**
 * Writes the shared settings (Settings screen). Profiles live in the same stored object but are
 * edited on the Profiles screen, so they are taken from what is stored *now*: a Settings draft
 * loaded earlier must never overwrite a profile saved in the meantime. Callers must run
 * `validateRegistry` first.
 */
export function useSaveRegistry() {
  const { execute } = useSetAppState();

  /**
   * `keepFirstProfile`: the screen saving does not edit the first profile (Settings), so its fields
   * (matcher, fallback, security context, pipeline id, name, catch-all, removed) come from what is
   * stored now, never from a draft loaded earlier. Setup edits them and leaves this off.
   */
  return async (
    registry: RoleRegistry,
    options: { keepFirstProfile?: boolean } = {},
  ) => {
    const stored = await readStoredRegistry();
    const next: RoleRegistry = {
      ...registry,
      maxConditionsPerRule: derivedMaxConditions(registry.roles),
      profiles: stored?.profiles ?? registry.profiles,
    };
    // The profile order is edited on the Profiles screen, like the profiles themselves.
    const storedOrder = stored ? stored.profileOrder : registry.profileOrder;
    if (storedOrder === undefined) delete next.profileOrder;
    else next.profileOrder = storedOrder;
    if (options.keepFirstProfile && stored) {
      next.routeMatcher = stored.routeMatcher;
      next.defaultSeverity = stored.defaultSeverity;
      next.securityContext = stored.securityContext;
      next.pipelineCustomId = stored.pipelineCustomId;
      for (const key of [
        "catchAllProfileId",
        "defaultProfileName",
        "defaultProfileRemoved",
      ] as const) {
        if (stored[key] === undefined) delete next[key];
        else (next as unknown as Record<string, unknown>)[key] = stored[key];
      }
    }
    await execute({
      key: REGISTRY_STATE_KEY,
      body: { value: JSON.stringify(next) },
    });
    notifyStateChanged(REGISTRY_STATE_KEY);
  };
}

/** Writes only the profiles (Profiles screen), on top of whatever is stored now, so shared
 * settings changed elsewhere are kept. */
/** Registry-level facts about the profiles, saved together with them. A missing key keeps what is
 * stored; `null` clears it. The catch-all is ONE field, so two catch-alls cannot be stored. */
export interface ProfilesPatch {
  /** New settings for the first profile (it is the registry's own fields). */
  firstProfile?: Pick<
    RoleRegistry,
    "routeMatcher" | "defaultSeverity" | "securityContext"
  >;
  catchAllProfileId?: string | null;
  defaultProfileName?: string | null;
  defaultProfileRemoved?: boolean;
  /** The order of the specific profiles; `null` clears it (back to the listing order). */
  profileOrder?: string[] | null;
}

export function useSaveProfiles() {
  const { execute } = useSetAppState();

  return async (profiles: Profile[], patch: ProfilesPatch = {}) => {
    const base = (await readStoredRegistry()) ?? emptyRegistry();
    const next: RoleRegistry = { ...base, profiles };
    if (patch.firstProfile) {
      next.routeMatcher = patch.firstProfile.routeMatcher;
      next.defaultSeverity = patch.firstProfile.defaultSeverity;
      next.securityContext = patch.firstProfile.securityContext;
    }
    if ("catchAllProfileId" in patch) {
      if (patch.catchAllProfileId)
        next.catchAllProfileId = patch.catchAllProfileId;
      else delete next.catchAllProfileId;
    }
    if ("defaultProfileName" in patch) {
      const n = patch.defaultProfileName?.trim();
      if (n) next.defaultProfileName = n;
      else delete next.defaultProfileName;
    }
    if (patch.defaultProfileRemoved !== undefined) {
      if (patch.defaultProfileRemoved) next.defaultProfileRemoved = true;
      else delete next.defaultProfileRemoved;
    }
    if ("profileOrder" in patch) {
      if (patch.profileOrder && patch.profileOrder.length > 0)
        next.profileOrder = patch.profileOrder;
      else delete next.profileOrder;
    }
    // Ids of profiles that are gone are dropped from the order, never left behind.
    if (next.profileOrder) {
      const known = new Set(listProfiles(next).map((p) => p.id));
      const kept = next.profileOrder.filter((id) => known.has(id));
      if (kept.length > 0) next.profileOrder = kept;
      else delete next.profileOrder;
    }
    // A catch-all that is no longer a profile is dropped, never left pointing at nothing.
    if (
      next.catchAllProfileId &&
      !listProfiles(next).some((p) => p.id === next.catchAllProfileId)
    )
      delete next.catchAllProfileId;
    await execute({
      key: REGISTRY_STATE_KEY,
      body: { value: JSON.stringify(next) },
    });
    notifyStateChanged(REGISTRY_STATE_KEY);
  };
}
