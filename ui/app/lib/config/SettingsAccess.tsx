import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  fetchSettingsAccess,
  UNKNOWN_ACCESS,
  type SettingsAccess,
} from "../deploy/access";

interface Value {
  /** False until the platform has answered; screens wait for it before they claim "not deployed". */
  loaded: boolean;
  access: SettingsAccess;
  refresh: () => void;
}

const Ctx = createContext<Value>({
  loaded: false,
  access: UNKNOWN_ACCESS,
  refresh: () => {},
});

/** Asks once what the signed-in user may do with the pipeline and routing settings. */
export const SettingsAccessProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [state, setState] = useState<{
    loaded: boolean;
    access: SettingsAccess;
  }>({ loaded: false, access: UNKNOWN_ACCESS });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchSettingsAccess().then((access) => {
      if (!cancelled) setState({ loaded: true, access });
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useSettingsAccess = () => useContext(Ctx);

/** True once we know the user may not read the pipelines schema: statuses must then say "no access"
 * instead of "not deployed" (Settings returns an empty list for a missing read grant). */
export const useCannotReadPipelines = (): boolean => {
  const { loaded, access } = useSettingsAccess();
  return loaded && access.pipelinesRead === "no";
};
