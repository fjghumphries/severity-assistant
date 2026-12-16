import React, { useEffect, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Switch } from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";
import { Modal } from "@dynatrace/strato-components/overlays";
import {
  Code,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";

import { readRouting, writeRouting } from "../../lib/deploy/pipelineApi";
import type { LiveRouting } from "../../lib/deploy/pipelineApi";
import { routeSwitchState } from "../../lib/deploy/routeSwitch";
import {
  planRoute,
  type RouteAction,
  type RoutePlacement,
  type RoutePlan,
  type RouteStateName,
} from "../../lib/deploy/routing";
import {
  DEPLOYMENT_CHANGED_KEY,
  notifyStateChanged,
} from "../../lib/config/stateEvents";
import { useSettingsAccess } from "../../lib/config/SettingsAccess";
import { useSharedRegistry } from "../../lib/config/ProfileContext";
import { routeOrderIds } from "../../lib/config/profileOrder";
import { accessProblem } from "../../lib/deploy/access";
import { Notice } from "../../components/Notice";

interface Props {
  profileName: string;
  /** Settings objectId of the deployed pipeline; null when it is not deployed. */
  pipelineObjectId: string | null;
  /** The matcher the route should have (the saved one). */
  matcher: string;
  routeDescription?: string;
  catchAll: boolean;
  /** The route's state as read from the tenant; null while it has not been read. */
  route: RouteStateName | null;
  /** The deployed pipeline matches the profile's rules (no unpublished changes). */
  upToDate: boolean;
  /** customId -> objectId of the deployed pipelines, to place the route by profile order. */
  pipelines: ReadonlyMap<string, string> | null;
  /** Called after the routing was written, so the caller can read the tenant again. */
  onChanged: () => void;
}

/**
 * Off / Live for one profile in the Profiles table: Live is "the route is enabled". The switch shows
 * the route as read from the tenant and only moves when a later read says it moved: flipping it
 * opens a confirm step with the real resulting route order and warnings, and a failed write leaves
 * the switch where the tenant is.
 */
export const ProfileRouteSwitch = ({
  profileName,
  pipelineObjectId,
  matcher,
  routeDescription,
  catchAll,
  route,
  upToDate,
  pipelines,
  onChanged,
}: Props) => {
  const { loaded, access } = useSettingsAccess();
  const { registry } = useSharedRegistry();
  // Same placement as the Pipeline route card: by profile order, the catch-all last.
  const placement: RoutePlacement = (() => {
    const ids = registry && pipelines ? routeOrderIds(registry, pipelines) : [];
    return pipelineObjectId !== null && ids.includes(pipelineObjectId)
      ? { byOrder: ids }
      : catchAll
        ? "after-app-routes"
        : "first";
  })();
  const placementKey = JSON.stringify(placement);
  const problem = loaded ? accessProblem(access) : null;
  const sw = routeSwitchState({
    route,
    deployed: pipelineObjectId !== null,
    upToDate,
    writable: problem === null,
  });
  const reason =
    problem !== null && problem.kind !== "write"
      ? "Your user cannot read the routing, so its state is unknown"
      : sw.reason;
  const [asking, setAsking] = useState<RouteAction | null>(null);
  const [live, setLive] = useState<LiveRouting | null>(null);
  const [plan, setPlan] = useState<RoutePlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);

  // Read the routing fresh when the question opens, so the plan is made from what the tenant has
  // now and not from the table's last read.
  useEffect(() => {
    if (asking === null || pipelineObjectId === null) return;
    let cancelled = false;
    setLive(null);
    setPlan(null);
    setError(null);
    readRouting()
      .then((r) => {
        if (cancelled) return;
        const ours = r.value.routingEntries.find(
          (e) => e.pipelineId === pipelineObjectId,
        );
        setLive(r);
        setPlan(
          planRoute(
            r.value.routingEntries,
            pipelineObjectId,
            // Turning off keeps the route's own matcher: only enabling applies the profile's.
            asking === "disable" ? (ours?.matcher ?? matcher) : matcher,
            asking,
            routeDescription,
            JSON.parse(placementKey) as RoutePlacement,
          ),
        );
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [asking, pipelineObjectId, matcher, routeDescription, placementKey]);

  const close = () => {
    if (writing) return;
    setAsking(null);
    setPlan(null);
    setLive(null);
    setError(null);
  };

  const confirm = async () => {
    if (!live || !plan) return;
    setWriting(true);
    setError(null);
    try {
      await writeRouting(live, plan.entries);
      setAsking(null);
      notifyStateChanged(DEPLOYMENT_CHANGED_KEY);
      onChanged();
    } catch (e) {
      // The switch stays where the tenant is. A version conflict means someone changed routing
      // since it was read: closing and flipping again plans from the new state.
      setError(
        `Routing was not changed (a version conflict means someone changed routing since it was read): ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setWriting(false);
    }
  };

  const enabling = asking === "enable";
  return (
    <>
      <span title={reason ?? undefined}>
        <Switch
          value={sw.live}
          disabled={!(sw.live ? sw.canTurnOff : sw.canTurnLive)}
          onChange={(on: boolean) => setAsking(on ? "enable" : "disable")}
          aria-label={`${profileName}: route Off or Live`}
        >
          {route === null ? "..." : sw.live ? "Live" : "Off"}
        </Switch>
      </span>

      <Modal
        title={
          enabling
            ? `Turn "${profileName}" Live?`
            : `Turn "${profileName}" Off?`
        }
        show={asking !== null}
        size="medium"
        onDismiss={close}
        footer={
          <Flex gap={8}>
            <Button
              variant="accent"
              color="primary"
              disabled={writing || !plan || plan.noChange}
              onClick={() => void confirm()}
            >
              {writing ? "Writing..." : enabling ? "Turn Live" : "Turn Off"}
            </Button>
            <Button variant="emphasized" disabled={writing} onClick={close}>
              Cancel
            </Button>
          </Flex>
        }
      >
        <Flex flexDirection="column" gap={12}>
          {enabling ? (
            <Paragraph>
              The route takes{" "}
              {catchAll ? (
                <Strong>every event no other app route takes</Strong>
              ) : (
                <>
                  the events matching <Code>{matcher.trim()}</Code>
                </>
              )}
              . Routes below it stop receiving those events.
            </Paragraph>
          ) : (
            <Paragraph>
              This profile stops receiving events. Severities already written
              stay.
            </Paragraph>
          )}
          {!plan && !error && <Text>Reading the current routing...</Text>}
          {plan?.noChange && (
            <Text>Nothing to change: the routing already looks like this.</Text>
          )}
          {plan?.warnings.map((w, i) => (
            <Notice key={i} tone="warning">
              {w}
            </Notice>
          ))}
          {error && (
            <Notice tone="critical" title="Not changed">
              {error}
            </Notice>
          )}
        </Flex>
      </Modal>
    </>
  );
};
