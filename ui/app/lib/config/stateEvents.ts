import { type MutableRefObject, useEffect, useRef } from "react";

/**
 * `useAppState` is a plain fetch-on-mount hook, not a shared cache: a component that stays mounted
 * (the status provider at the app root, for one) keeps whatever it read first and never learns that
 * another screen saved something. Every save therefore announces the App State key it wrote, and
 * every reader of that key refetches. Without this, the deploy banner would go on describing the
 * state from before the user's last save.
 */
const EVENT = "sa-state-changed";

/** Announced when what is deployed or routed in the tenant changed (not an App State key). */
export const DEPLOYMENT_CHANGED_KEY = "severity-assistant.deployment";

export function notifyStateChanged(key: string): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: key }));
  }
}

/** The newest value in a ref, so a long-lived listener never calls a stale callback. */
export function useLatest<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

function useRefetchOnMatch(
  target: string,
  exact: boolean,
  refetch: () => unknown,
): void {
  const latest = useLatest(refetch);
  useEffect(() => {
    const onChange = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (
        typeof key === "string" &&
        (exact ? key === target : key.startsWith(target))
      )
        void latest.current();
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [target, exact, latest]);
}

/** Like `useRefetchOnStateChange`, for every key that starts with `prefix` (all profiles' rules). */
export function useRefetchOnStatePrefix(
  prefix: string,
  refetch: () => unknown,
): void {
  useRefetchOnMatch(prefix, false, refetch);
}

export function useRefetchOnStateChange(
  key: string,
  refetch: () => unknown,
): void {
  useRefetchOnMatch(key, true, refetch);
}
