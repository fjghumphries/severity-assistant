import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import type { RoleRegistry } from "../types/registry";
import {
  DEFAULT_PROFILE_ID,
  effectiveRegistry,
  listProfiles,
  ProfileSummary,
  resolveProfileId,
} from "./profiles";
import { useRegistry } from "./useRegistry";

const STORAGE_KEY = "severity-assistant.profile";
const RECENT_KEY = "severity-assistant.profile-recent";
const ALL_KEY = "severity-assistant.profile-all";
const MAX_RECENT = 5;

type RegistryState = ReturnType<typeof useRegistry>;

interface ProfileContextValue {
  requestedId: string;
  setRequestedId: (id: string) => void;
  /** Profiles worked on lately, newest first (may include ones since removed). */
  recentIds: string[];
  /** The user's explicit choice of "All profiles", or null when never chosen. */
  allRequested: boolean | null;
  setAllRequested: (on: boolean) => void;
  /** One shared read of the registry for everything profile-related (the switcher, the bar, the
   * Profiles tab), so a save on one screen is seen by the others after a refetch. */
  registryState: RegistryState;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

function useCtx(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("ProfileProvider is missing: wrap the app in it.");
  return ctx;
}

function readStored(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? DEFAULT_PROFILE_ID;
  } catch {
    return DEFAULT_PROFILE_ID;
  }
}

function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(
      window.localStorage.getItem(RECENT_KEY) ?? "[]",
    );
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

function readAll(): boolean | null {
  try {
    const v = window.localStorage.getItem(ALL_KEY);
    return v === "1" ? true : v === "0" ? false : null;
  } catch {
    return null;
  }
}

/** Holds which profile the user is working on; shared by every tab so Rules, Pipeline and
 * Events always refer to the same one. Remembered across reloads. */
export const ProfileProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const registryState = useRegistry();
  const [requestedId, setState] = useState<string>(readStored);
  const [recentIds, setRecentIds] = useState<string[]>(readRecent);
  const [allRequested, setAllState] = useState<boolean | null>(readAll);
  const setAllRequested = useCallback((on: boolean) => {
    setAllState(on);
    try {
      window.localStorage.setItem(ALL_KEY, on ? "1" : "0");
    } catch {
      // Not remembered: the choice still applies to this session.
    }
  }, []);
  const setRequestedId = useCallback(
    (id: string) => {
      // Choosing a profile means leaving the "All profiles" overview.
      setAllRequested(false);
      setState(id);
      setRecentIds((prev) => {
        const next = [id, ...prev.filter((x) => x !== id)].slice(0, MAX_RECENT);
        try {
          window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
        } catch {
          // Not remembered: the list still works for this session.
        }
        return next;
      });
      try {
        window.localStorage.setItem(STORAGE_KEY, id);
      } catch {
        // Not persisted (private mode): the selection still works for this session.
      }
    },
    [setAllRequested],
  );
  const value = useMemo(
    () => ({
      requestedId,
      setRequestedId,
      recentIds,
      allRequested,
      setAllRequested,
      registryState,
    }),
    [
      requestedId,
      setRequestedId,
      recentIds,
      allRequested,
      setAllRequested,
      registryState,
    ],
  );
  return (
    <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>
  );
};

/** The shared registry read (same shape as `useRegistry`), for screens that must stay in sync
 * with the profile switcher. */
export function useSharedRegistry(): RegistryState {
  return useCtx().registryState;
}

/** The profile id in use: the selected one if it still exists, otherwise the default. */
export function useProfileId(): string {
  const { requestedId, registryState } = useCtx();
  return resolveProfileId(registryState.registry, requestedId);
}

/**
 * Whether the app is showing every profile ("All profiles") instead of one. It follows the user's
 * choice in the top bar; before any choice it is on once there is more than one profile (the
 * central-admin case) and off with a single profile, where there is nothing to compare. Screens that
 * can only work on one profile (Pipeline) ask for a choice instead of guessing.
 */
export function useAllProfilesScope(): {
  allProfiles: boolean;
  setAllProfiles: (on: boolean) => void;
} {
  const { allRequested, setAllRequested, registryState } = useCtx();
  const count = listProfiles(registryState.registry).length;
  return {
    allProfiles: count > 1 && (allRequested ?? true),
    setAllProfiles: setAllRequested,
  };
}

export function useProfiles(): {
  profiles: ProfileSummary[];
  profileId: string;
  profile: ProfileSummary;
  setProfileId: (id: string) => void;
  /** Recently used profiles that still exist, newest first. */
  recent: ProfileSummary[];
} {
  const { setRequestedId, recentIds, registryState } = useCtx();
  const profileId = useProfileId();
  const profiles = useMemo(
    () => listProfiles(registryState.registry),
    [registryState.registry],
  );
  const profile = profiles.find((p) => p.id === profileId) ?? profiles[0];
  const recent = useMemo(
    () =>
      recentIds
        .map((id) => profiles.find((p) => p.id === id))
        .filter((p): p is ProfileSummary => p !== undefined),
    [recentIds, profiles],
  );
  return {
    profiles,
    profileId,
    profile,
    setProfileId: setRequestedId,
    recent,
  };
}

/** Like `useRegistry`, but with the selected profile's pipeline id, matcher, fallback and
 * security context applied -- what the compiler, planner and route code should be given. */
export function useEffectiveRegistry() {
  const result = useSharedRegistry();
  const profileId = useProfileId();
  const registry: RoleRegistry | null = useMemo(
    () =>
      result.registry ? effectiveRegistry(result.registry, profileId) : null,
    [result.registry, profileId],
  );
  return { ...result, registry };
}
