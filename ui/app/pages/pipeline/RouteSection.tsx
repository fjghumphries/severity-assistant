import React, { useCallback, useEffect, useMemo, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Code,
  Paragraph,
  Strong,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Checkbox, Switch } from "@dynatrace/strato-components/forms";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { downloadBackup, makeBackup } from "../../lib/backup/backupFile";
import {
  readPipelineIndex,
  readRouting,
  ROUTING_SCHEMA_ID,
  writeRouting,
} from "../../lib/deploy/pipelineApi";
import type { LiveRouting } from "../../lib/deploy/pipelineApi";
import {
  describeRouteStateFor,
  isLastAppRoute,
  planRoute,
  RouteAction,
  RoutePlacement,
  RouteStateName,
} from "../../lib/deploy/routing";
import { useSharedRegistry } from "../../lib/config/ProfileContext";
import { routeOrderIds } from "../../lib/config/profileOrder";
import { routeSwitchState } from "../../lib/deploy/routeSwitch";
import { Intro } from "../../components/HelpTip";

interface Props {
  /** Settings objectId of the deployed app pipeline (the routing entry's pipelineId). */
  pipelineObjectId: string;
  matcher: string;
  /** True only when the deployed pipeline equals what the current rules compile to. */
  pipelineUpToDate: boolean;
  /** Route description for this profile; makes the route recognisable as app-managed. */
  routeDescription?: string;
  /** True for the catch-all profile: its route is always placed after the app's other routes. */
  catchAll?: boolean;
  /** Reports the route state upward so the page can show it in the process overview. */
  onState?: (state: RouteStateName | null) => void;
}

const STATE_TEXT = {
  absent: "No route points at the app pipeline: it receives no events.",
  disabled:
    "The app route exists but is disabled: the pipeline receives no events.",
  shadowed:
    "The app route is enabled but an enabled catch-all above it takes every event first.",
  live: "The app route is live: the pipeline sets event.severity on matching events.",
  outdated:
    "The app route is live, but its matcher is out of date: it still takes the events of the previous matcher.",
} as const;

/**
 * Route control (D6b): a separate, explicitly confirmed action -- never a side effect of saving
 * rules. Enabling puts the app's single entry first (first match wins) and leaves every other
 * entry untouched; disabling is the one-click rollback. A routing backup is downloaded before
 * every write when ticked
 * (off by default); `RestoreSection` loads those files back.
 */
export const RouteSection = ({
  pipelineObjectId,
  matcher,
  pipelineUpToDate,
  routeDescription,
  catchAll = false,
  onState,
}: Props) => {
  const [routing, setRouting] = useState<LiveRouting | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<RouteAction | null>(null);
  const [writing, setWriting] = useState(false);
  const [backupFirst, setBackupFirst] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { registry } = useSharedRegistry();
  const [pipelines, setPipelines] = useState<Map<string, string> | null>(null);

  const load = useCallback(async () => {
    try {
      setRouting(await readRouting());
      // Where the route goes follows the profile order; without the index it falls back to the old rule.
      readPipelineIndex().then(setPipelines, () => setPipelines(null));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const state = useMemo(
    () =>
      routing
        ? describeRouteStateFor(
            routing.value.routingEntries,
            pipelineObjectId,
            matcher,
          )
        : null,
    [routing, pipelineObjectId, matcher],
  );
  const stateName = state?.state ?? null;
  const sw = routeSwitchState({
    route: stateName,
    deployed: true,
    upToDate: pipelineUpToDate,
    writable: true,
  });
  useEffect(() => {
    onState?.(stateName);
  }, [stateName, onState]);

  // The route goes among the app's other routes by the profile order (the catch-all last).
  const placement = useMemo<RoutePlacement>(() => {
    const ids = registry && pipelines ? routeOrderIds(registry, pipelines) : [];
    return ids.includes(pipelineObjectId)
      ? { byOrder: ids }
      : catchAll
        ? "after-app-routes"
        : "first";
  }, [registry, pipelines, pipelineObjectId, catchAll]);
  const plan = useMemo(
    () =>
      routing && pending
        ? planRoute(
            routing.value.routingEntries,
            pipelineObjectId,
            matcher,
            pending,
            routeDescription,
            placement,
          )
        : null,
    [routing, pending, pipelineObjectId, matcher, routeDescription, placement],
  );
  // The catch-all must be the last of the app's routes, or it would take events that belong to a
  // specific profile. Offered as a fix, never moved silently.
  const misplaced =
    catchAll &&
    routing !== null &&
    stateName !== null &&
    stateName !== "absent" &&
    !isLastAppRoute(routing.value.routingEntries, pipelineObjectId);

  const apply = async () => {
    if (!routing || !plan) return;
    setWriting(true);
    setMessage(null);
    try {
      if (backupFirst)
        downloadBackup(makeBackup("routing", ROUTING_SCHEMA_ID, routing));
      await writeRouting(routing, plan.entries);
      setMessage(
        plan.action === "disable"
          ? "Route disabled."
          : stateName === "outdated"
            ? "Route updated."
            : "Route enabled.",
      );
    } catch (e) {
      setMessage(
        `Routing write failed (a version conflict means someone changed routing since it was read): ${e instanceof Error ? e.message : String(e)}`,
      );
    } finally {
      setWriting(false);
      setPending(null);
      await load();
    }
  };

  return (
    <Flex flexDirection="column" gap={8}>
      <Intro
        tip={
          <>
            Routing decides which events go through this pipeline. Enabling it
            is what makes severities change. The route takes every event its
            matcher matches, so routes below it stop receiving them. It is
            placed among this app&apos;s other routes by the profile order
            (Profiles tab).
          </>
        }
      >
        Routing decides which events use this pipeline.
      </Intro>
      {error && (
        <Flex alignItems="center" gap={8}>
          <CriticalIcon />
          <Paragraph>Could not read routing: {error}</Paragraph>
          <Button variant="emphasized" onClick={() => void load()}>
            Retry
          </Button>
        </Flex>
      )}
      {state && <Paragraph>{STATE_TEXT[state.state]}</Paragraph>}
      {catchAll && (
        <Paragraph>
          This profile is the catch-all: its route is placed after the other
          Severity Assistant routes, so a specific profile always wins and this
          one only gets the events nobody else took.
        </Paragraph>
      )}
      {misplaced && !pending && (
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <CriticalIcon />
          <Paragraph>
            Another Severity Assistant route sits below the catch-all, so it
            never receives its events.
          </Paragraph>
          <Button
            variant="default"
            disabled={writing}
            onClick={() => setPending("enable")}
          >
            Move to last...
          </Button>
        </Flex>
      )}
      {state?.state === "outdated" && (
        <Paragraph>
          The route takes <Code>{state.liveMatcher?.trim()}</Code>; this profile
          now takes <Code>{matcher.trim()}</Code>. Update the route to apply the
          new matcher.
        </Paragraph>
      )}
      {state?.shadowedBy.map((e) => (
        <Paragraph key={e.pipelineId}>
          Shadowed by: <Strong>{e.description}</Strong> (matcher{" "}
          {e.matcher.trim()})
        </Paragraph>
      ))}
      {!pipelineUpToDate && (
        <Paragraph>
          Deploy the pipeline first: the deployed pipeline does not match the
          current rules, and enabling the route would send live events through a
          stale version.
        </Paragraph>
      )}

      {plan && (
        <Flex flexDirection="column" gap={4}>
          <Paragraph>
            <Strong>
              {plan.action === "enable" ? "Enable" : "Disable"} the app route.
            </Strong>{" "}
            Resulting order:{" "}
            {plan.entries
              .map((e) => `${e.description}${e.enabled ? "" : " (disabled)"}`)
              .join(" > ")}
          </Paragraph>
          {plan.warnings.map((w, i) => (
            <Paragraph key={i}>Warning: {w}</Paragraph>
          ))}
          <Checkbox
            value={backupFirst}
            onChange={setBackupFirst}
            disabled={writing}
          >
            Download a backup of the current routing first
          </Checkbox>
        </Flex>
      )}

      <Flex gap={12} alignItems="center" flexWrap="wrap">
        {!pending ? (
          <>
            {/* Off / Live: the position is the route as read from the tenant, never a guess, and
                a change goes through the confirm step below before anything is written. */}
            <Switch
              value={sw.live}
              disabled={writing || !(sw.live ? sw.canTurnOff : sw.canTurnLive)}
              onChange={(on: boolean) => setPending(on ? "enable" : "disable")}
              aria-label="Route Off or Live"
            >
              {routing === null ? "..." : sw.live ? "Live" : "Off"}
            </Switch>
            {(state?.state === "outdated" || state?.state === "shadowed") && (
              <Button
                variant="accent"
                color="primary"
                disabled={!routing || writing || !pipelineUpToDate}
                onClick={() => setPending("enable")}
              >
                {state.state === "outdated"
                  ? "Update route..."
                  : "Move route up..."}
              </Button>
            )}
            {sw.reason && <Paragraph>{sw.reason}</Paragraph>}
          </>
        ) : (
          <>
            <Button
              variant="accent"
              color="primary"
              disabled={writing || plan?.noChange}
              onClick={() => void apply()}
            >
              {writing ? "Writing..." : "Confirm"}
            </Button>
            <Button
              variant="emphasized"
              disabled={writing}
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
          </>
        )}
      </Flex>
      {message && <Paragraph>{message}</Paragraph>}
    </Flex>
  );
};
