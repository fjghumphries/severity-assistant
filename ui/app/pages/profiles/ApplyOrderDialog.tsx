import React, { useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Modal } from "@dynatrace/strato-components/overlays";

import { errorText } from "../../lib/errorText";
import {
  readPipelineIndex,
  readRouting,
  writeRouting,
} from "../../lib/deploy/pipelineApi";
import { planRouteOrder, type RoutingEntry } from "../../lib/deploy/routing";
import { routeOrderIds } from "../../lib/config/profileOrder";
import type { RoleRegistry } from "../../lib/types/registry";

/** The dialog's open flag, its write state, and the write itself. */
export function useApplyRouteOrder(
  registry: RoleRegistry | null,
  onApplied: () => void,
) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "writing" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  /** Writes the saved profile order into the live route list: only the app's own slots change. */
  const apply = async () => {
    if (!registry) return;
    setState("writing");
    setError(null);
    try {
      // Read fresh: routing is one object for the whole tenant and anyone may have changed it.
      const [live, pipelines] = await Promise.all([
        readRouting(),
        readPipelineIndex(),
      ]);
      const plan = planRouteOrder(
        live.value.routingEntries,
        routeOrderIds(registry, pipelines),
      );
      if (plan.changed) await writeRouting(live, plan.entries);
      setOpen(false);
      setState("idle");
      onApplied();
    } catch (e) {
      setState("error");
      setError(errorText(e));
    }
  };

  return {
    open,
    state,
    error,
    apply,
    close: () => setOpen(false),
    show: () => {
      setError(null);
      setState("idle");
      setOpen(true);
    },
  };
}

interface ApplyOrderDialogProps {
  apply: ReturnType<typeof useApplyRouteOrder>;
  /** The route list as it would be after applying; null when nothing differs. */
  plan: { entries: RoutingEntry[] } | null;
}

export const ApplyOrderDialog = ({ apply, plan }: ApplyOrderDialogProps) => (
  <Modal
    title="Apply the profile order to the routes"
    show={apply.open}
    size="medium"
    onDismiss={apply.close}
    footer={
      <Flex alignItems="center" gap={12}>
        <Button
          variant="accent"
          color="primary"
          disabled={apply.state === "writing" || !plan}
          onClick={() => void apply.apply()}
        >
          {apply.state === "writing" ? "Writing..." : "Apply order"}
        </Button>
        <Button variant="emphasized" onClick={apply.close}>
          Cancel
        </Button>
      </Flex>
    }
  >
    <Flex flexDirection="column" gap={12}>
      <Text>
        Only this app&apos;s routes move. Others stay where they are. Order
        after applying:
      </Text>
      <ol style={{ margin: 0, paddingLeft: 20 }}>
        {(plan?.entries ?? []).map((e) => (
          <li key={e.pipelineId}>
            <Text>
              {e.description}
              {e.enabled ? "" : " (disabled)"}
            </Text>
          </li>
        ))}
      </ol>
      {apply.state === "error" && apply.error && <Text>{apply.error}</Text>}
    </Flex>
  </Modal>
);
