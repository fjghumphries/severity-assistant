import { useCallback, useEffect, useState } from "react";

import { errorText } from "../../lib/errorText";
import type { LivePipeline } from "../../lib/deploy/plan";
import { readLivePipeline } from "../../lib/deploy/pipelineApi";

export type LiveState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; live: LivePipeline | null };

/**
 * Reads the profile's live pipeline and re-reads on demand. `canRead` is false until the user's
 * access is known and when they may not read: an empty list would be shown as "not deployed", so
 * nothing is read then. A refresh keeps the last result on screen instead of going back to loading.
 */
export function useLivePipeline(
  customId: string | undefined,
  canRead: boolean,
) {
  const [liveState, setLiveState] = useState<LiveState>({ status: "loading" });

  const loadLive = useCallback(async () => {
    if (!customId || !canRead) return;
    setLiveState((prev) =>
      prev.status === "ready" ? prev : { status: "loading" },
    );
    try {
      setLiveState({ status: "ready", live: await readLivePipeline(customId) });
    } catch (e) {
      setLiveState({
        status: "error",
        message: errorText(e),
      });
    }
  }, [customId, canRead]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  return { liveState, loadLive };
}
