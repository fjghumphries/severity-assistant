import React, { useCallback, useEffect, useMemo, useState } from "react";

import { Divider, Flex } from "@dynatrace/strato-components/layouts";
import { useNavigate } from "react-router-dom";
import {
  Heading,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import {
  Accordion,
  ProgressCircle,
} from "@dynatrace/strato-components/content";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { compile } from "../lib/compiler";
import { useRules } from "../lib/config/useRules";
import {
  useEffectiveRegistry,
  useProfiles,
} from "../lib/config/ProfileContext";
import { buildDeployPlan, LivePipeline } from "../lib/deploy/plan";
import { downloadBackup, makeBackup } from "../lib/backup/backupFile";
import {
  describeWriteError,
  PIPELINES_SCHEMA_ID,
  readLivePipeline,
  writePipeline,
} from "../lib/deploy/pipelineApi";
import { PageHeader } from "../components/PageHeader";
import { useFlowStatus } from "../lib/config/FlowStatus";
import type { StepState } from "../components/steps";
import { DeployPanel } from "./pipeline/DeployPanel";
import { KpiTiles } from "./pipeline/KpiTiles";
import { BudgetMeter } from "./pipeline/BudgetMeter";
import { PlanDetailsContent } from "./pipeline/PlanDetails";
import { RestoreSection } from "./pipeline/RestoreSection";
import { UninstallSection } from "./pipeline/UninstallSection";
import { RouteSection } from "./pipeline/RouteSection";
import type { RouteStateName } from "../lib/deploy/routing";
import { useAnomalyDetectors } from "../lib/queries/useAnomalyDetectors";
import { summarizePlan } from "../lib/deploy/describe";
import { useDetectorNameLookup } from "./rules/shared";
import {
  disabledDetectorRules,
  staleDetectorRules,
} from "../lib/rules/staleDetectors";
import { DisabledDetectorNotice } from "./rules/DisabledDetectorNotice";
import { Notice } from "../components/Notice";
import { useSettingsAccess } from "../lib/config/SettingsAccess";
import { accessProblem } from "../lib/deploy/access";
import { StepRow } from "../components/StepRow";

type LiveState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; live: LivePipeline | null };

/**
 * Pipeline tab (Phase 4, docs/04 "Write protocol"): compile the current rules, read what is
 * live under the app's customId, show exactly what a save would add / change / remove with
 * foreign processors called out, then write with the version token captured at read time.
 *
 * Deliberately does NOT touch routing: an unrouted pipeline receives no events, so deploying
 * here is inert until the route is repointed -- a separate, explicitly confirmed action (D6b)
 * that follows a shadow run (docs/09).
 */
export const Pipeline = () => {
  const {
    rules,
    isLoading: rulesLoading,
    isError: rulesError,
    error: rulesErrorMsg,
  } = useRules();
  const {
    registry,
    isLoading: registryLoading,
    isError: registryError,
  } = useEffectiveRegistry();

  const { profiles, profile } = useProfiles();
  const isCatchAllProfile = profile.catchAll;
  const { refresh: refreshFlowStatus } = useFlowStatus();
  const { loaded: accessLoaded, access } = useSettingsAccess();
  const problem = accessLoaded ? accessProblem(access) : null;
  const cannotRead = problem?.kind === "read";
  const cannotWrite = problem?.kind === "write";
  const [liveState, setLiveState] = useState<LiveState>({ status: "loading" });
  const [confirming, setConfirming] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [backupFirst, setBackupFirst] = useState(false);
  const navigate = useNavigate();
  const [routeState, setRouteState] = useState<RouteStateName | null>(null);
  // An outdated route is live too: it still takes events, just by its previous matcher.
  const routeIsOn = routeState === "live" || routeState === "outdated";
  const [deployMessage, setDeployMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const customId = registry?.pipelineCustomId;

  const loadLive = useCallback(async () => {
    // Wait until we know what the user may do, and never read what we may not read: an empty list
    // would be shown as "not deployed".
    if (!customId || !accessLoaded || cannotRead) return;
    setLiveState((prev) =>
      prev.status === "ready" ? prev : { status: "loading" },
    );
    try {
      setLiveState({ status: "ready", live: await readLivePipeline(customId) });
    } catch (e) {
      setLiveState({
        status: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, [customId, accessLoaded, cannotRead]);

  useEffect(() => {
    void loadLive();
  }, [loadLive]);

  const compiled = useMemo(
    () => (registry ? compile(rules, registry) : null),
    [rules, registry],
  );

  const plan = useMemo(() => {
    if (!compiled?.ok || liveState.status !== "ready") return null;
    return buildDeployPlan(compiled.pipeline, liveState.live);
  }, [compiled, liveState]);

  const {
    detectors,
    isLoading: detectorsLoading,
    error: detectorsError,
  } = useAnomalyDetectors();
  const detectorsReadable = !detectorsLoading && detectorsError === undefined;
  const detectorName = useDetectorNameLookup(detectors, detectorsReadable);
  const staleRules = staleDetectorRules(rules, detectors, detectorsReadable);
  const disabledRules = disabledDetectorRules(
    rules,
    detectors,
    detectorsReadable,
  );
  const summary = useMemo(
    () =>
      plan && registry && liveState.status === "ready"
        ? summarizePlan(plan, liveState.live, { rules, registry, detectorName })
        : null,
    [plan, registry, rules, liveState, detectorName],
  );

  // A success note describes the moment of writing and is wrong a step later (e.g. "inert" once the
  // route is enabled), so it goes away when the route changes; errors stay until the next attempt.
  useEffect(() => {
    setDeployMessage((prev) => (prev?.ok ? null : prev));
    // The side rail shows whether the route is live; it must follow a route change made here.
    refreshFlowStatus();
  }, [routeState, refreshFlowStatus]);

  const shownMessage = deployMessage?.ok
    ? {
        ok: true,
        text: routeIsOn
          ? "Pipeline written. The route is live, so new events use it now."
          : "Pipeline written. It stays inert until a route points at it.",
      }
    : deployMessage;

  const deploy = async () => {
    if (!plan || liveState.status !== "ready") return;
    setDeploying(true);
    setDeployMessage(null);
    try {
      if (backupFirst && liveState.live) {
        downloadBackup(
          makeBackup("pipeline", PIPELINES_SCHEMA_ID, liveState.live),
        );
      }
      await writePipeline(plan, liveState.live);
      setDeployMessage({ ok: true, text: "" });
    } catch (e) {
      // A version conflict lands here: do not retry blindly -- re-read, re-diff, ask (docs/04).
      const msg = describeWriteError(e);
      setDeployMessage({
        ok: false,
        text: `Write failed (if this is a version conflict, someone changed the pipeline since it was read -- review the refreshed diff): ${msg}`,
      });
    } finally {
      setDeploying(false);
      setConfirming(false);
      await loadLive();
      refreshFlowStatus();
    }
  };

  if (rulesLoading || registryLoading || liveState.status === "loading") {
    return (
      <Flex flexDirection="column" padding={24} gap={16}>
        <Heading level={2}>Pipeline</Heading>
        <Flex alignItems="center" gap={8}>
          <ProgressCircle />
          <Paragraph>
            Loading rules, registry and the live pipeline...
          </Paragraph>
        </Flex>
      </Flex>
    );
  }

  if (rulesError || registryError || !registry || !compiled) {
    return (
      <Flex flexDirection="column" padding={24} gap={16}>
        <Heading level={2}>Pipeline</Heading>
        <Notice tone="critical">
          {rulesErrorMsg ?? "Failed to load rules or the role registry."}
        </Notice>
      </Flex>
    );
  }

  if (cannotRead && problem) {
    return (
      <Flex flexDirection="column" padding={24} gap={16}>
        <Heading level={2}>Pipeline</Heading>
        <Notice tone="warning" title="You cannot see what is deployed">
          {problem.text}
        </Notice>
      </Flex>
    );
  }

  if (liveState.status === "error") {
    return (
      <Flex flexDirection="column" padding={24} gap={16}>
        <Heading level={2}>Pipeline</Heading>
        <Flex alignItems="center" gap={8}>
          <CriticalIcon />
          <Paragraph>
            Could not read the live pipeline: {liveState.message}
          </Paragraph>
          <Button variant="emphasized" onClick={() => void loadLive()}>
            Retry
          </Button>
        </Flex>
      </Flex>
    );
  }

  const activeRules = rules.filter((r) => r.enabled).length;
  const upToDate = plan?.noChange === true || plan?.wordingOnly === true;
  const deployStatus: StepState = !compiled.ok
    ? { label: "Blocked by rule errors", tone: "critical" }
    : !liveState.live
      ? { label: "Not created yet", tone: "warning" }
      : upToDate
        ? {
            label: plan?.wordingOnly
              ? "Up to date (wording differs)"
              : "Up to date",
            tone: "success",
          }
        : { label: "Changes pending", tone: "warning" };
  const routeStatus: StepState =
    routeState === "live"
      ? { label: "Live", tone: "success" }
      : routeState === "outdated"
        ? { label: "Route out of date", tone: "warning" }
        : routeState === "shadowed"
          ? { label: "Shadowed", tone: "critical" }
          : routeState === "disabled"
            ? { label: "Disabled", tone: "neutral" }
            : { label: "Not routed", tone: "neutral" };

  return (
    <Flex flexDirection="column" padding={24} gap={16}>
      <PageHeader
        title={profiles.length > 1 ? `Pipeline -- ${profile.name}` : "Pipeline"}
        subtitle="Turn this profile's rules into a live severity pipeline. Nothing reaches an event until its route is on."
        note={
          !compiled.ok
            ? "These rules do not compile yet -- see below."
            : activeRules === 0
              ? registry.defaultSeverity.mode === "leave"
                ? "No rules: deploying would leave every severity as it is."
                : `No rules: deploying would set severity ${registry.defaultSeverity.value} on every event this profile takes.`
              : undefined
        }
      />

      {problem && !cannotRead && (
        <Notice
          tone="warning"
          title={
            cannotWrite ? "You can look, but not change" : "Routing not visible"
          }
        >
          {problem.text}
        </Notice>
      )}

      {!compiled.ok && (
        <Flex flexDirection="column" gap={4}>
          <Flex alignItems="center" gap={8}>
            <CriticalIcon />
            <Strong>Rules do not compile -- fix these before deploying</Strong>
          </Flex>
          {compiled.errors.map((issue, i) => (
            <Paragraph key={i}>{issue.message}</Paragraph>
          ))}
        </Flex>
      )}

      {staleRules.length > 0 && (
        <Notice
          tone="warning"
          title={`${staleRules.length} rule${staleRules.length === 1 ? "" : "s"} will match nothing`}
        >
          {staleRules.length === 1 ? "It targets" : "They target"} an anomaly
          detector that no longer exists (deleted, or re-created under a new
          id). Publishing still works, but{" "}
          {staleRules.length === 1 ? "that rule has" : "those rules have"} no
          effect:{" "}
          {staleRules
            .slice(0, 5)
            .map((r) => r.name)
            .join(", ")}
          {staleRules.length > 5 ? `, and ${staleRules.length - 5} more` : ""}.
          Edit {staleRules.length === 1 ? "it" : "them"} on Rules and choose the
          detector to use now, or delete.
        </Notice>
      )}
      <DisabledDetectorNotice
        rules={disabledRules}
        detectorName={detectorName}
      />
      {routeIsOn && activeRules === 0 && upToDate && (
        <Notice tone="warning" title="The route is live but there are no rules">
          This profile takes the events its route matches and has no rule to
          apply to them, so it only writes the fallback severity (if one is
          set). Add rules on Rules and publish, or switch the route off.
        </Notice>
      )}
      {compiled.ok &&
        compiled.warnings.map((w, i) => (
          <Paragraph key={i}>Warning: {w.message}</Paragraph>
        ))}
      {compiled.ok && <BudgetMeter stats={compiled.stats} />}

      {/* The three things to do, in the order you do them. The step that needs you is open. */}
      <fieldset
        disabled={cannotWrite}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <Flex flexDirection="column" gap={16}>
          <StepRow
            n={1}
            title="Publish the pipeline"
            status={deployStatus}
            alwaysOpen
          >
            {compiled.ok && plan && summary ? (
              <Flex flexDirection="column" gap={16}>
                <KpiTiles summary={summary} />
                <DeployPanel
                  plan={plan}
                  summary={summary}
                  registry={registry}
                  activeRules={activeRules}
                  processorCount={compiled.stats.processorCount}
                  backupFirst={backupFirst}
                  onBackupFirst={setBackupFirst}
                  confirming={confirming}
                  deploying={deploying}
                  needsConfirm={routeIsOn}
                  onStart={() =>
                    routeIsOn ? setConfirming(true) : void deploy()
                  }
                  onConfirm={() => void deploy()}
                  onCancel={() => setConfirming(false)}
                  onRefresh={() => void loadLive()}
                  message={shownMessage}
                  onDownloadBackup={
                    deployMessage?.ok && liveState.live
                      ? () => {
                          if (liveState.live)
                            downloadBackup(
                              makeBackup(
                                "pipeline",
                                PIPELINES_SCHEMA_ID,
                                liveState.live,
                              ),
                            );
                        }
                      : undefined
                  }
                />
              </Flex>
            ) : (
              <Paragraph>
                Fix the rules first: they do not compile yet.
              </Paragraph>
            )}
          </StepRow>

          <StepRow
            n={2}
            title="Send events to it (route)"
            status={routeStatus}
            blockedReason={
              liveState.live ? undefined : "Publish the pipeline first"
            }
            alwaysOpen
          >
            {liveState.live && problem?.kind === "routing-read" && (
              <Paragraph>
                The route cannot be shown: your user may not read the routing
                settings.
              </Paragraph>
            )}
            {liveState.live && problem?.kind !== "routing-read" && (
              <RouteSection
                routeDescription={registry.routeDescription}
                pipelineObjectId={liveState.live.objectId}
                matcher={registry.routeMatcher}
                pipelineUpToDate={upToDate}
                catchAll={isCatchAllProfile}
                onState={setRouteState}
              />
            )}
          </StepRow>

          <StepRow
            n={3}
            title="Check the result"
            blockedReason={routeIsOn ? undefined : "Needs a live route"}
            alwaysOpen
          >
            <Flex flexDirection="column" gap={8} alignItems="flex-start">
              <Paragraph>
                See which severities events actually received, and how they
                changed.
              </Paragraph>
              <Button variant="default" onClick={() => navigate("/results")}>
                Open Validate
              </Button>
            </Flex>
          </StepRow>
        </Flex>
      </fieldset>

      {/* Used rarely, so out of the way: the steps above are the act, this is the safety net. */}
      <Divider />
      <fieldset
        disabled={cannotWrite}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        <Accordion>
          <Accordion.Section id="backup">
            <Accordion.SectionLabel>Backup / Restore</Accordion.SectionLabel>
            <Accordion.SectionContent>
              <Flex flexDirection="column" gap={16}>
                <Text>
                  Backups are files saved on your computer. The pipeline and the
                  routing list are backed up and restored separately. To reset
                  the whole app, go to Settings &gt; Remove and reset.
                </Text>
                <Flex gap={16} flexWrap="wrap">
                  <RestoreSection
                    kind="pipeline"
                    customId={registry.pipelineCustomId}
                    live={liveState.live}
                    onRestored={() => void loadLive()}
                  />
                  <RestoreSection
                    kind="routing"
                    customId={registry.pipelineCustomId}
                    live={liveState.live}
                    onRestored={() => void loadLive()}
                  />
                </Flex>
                {plan && <PlanDetailsContent plan={plan} />}
              </Flex>
            </Accordion.SectionContent>
          </Accordion.Section>
          {liveState.status === "ready" && (
            <Accordion.Section id="uninstall">
              <Accordion.SectionLabel>Uninstall</Accordion.SectionLabel>
              <Accordion.SectionContent>
                <UninstallSection
                  compact
                  profileName={profile.name}
                  customId={registry.pipelineCustomId}
                  deployed={liveState.live !== null}
                  routeIsLive={routeIsOn}
                  onDone={() => {
                    void loadLive();
                    refreshFlowStatus();
                  }}
                />
              </Accordion.SectionContent>
            </Accordion.Section>
          )}
        </Accordion>
      </fieldset>

      {shownMessage && !(compiled.ok && plan) && (
        <Flex alignItems="center" gap={8}>
          {!shownMessage.ok && <CriticalIcon />}
          <Paragraph>{shownMessage.text}</Paragraph>
        </Flex>
      )}
    </Flex>
  );
};
