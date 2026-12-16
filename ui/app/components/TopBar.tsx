import React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Strong,
  Text,
  TextEllipsis,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";
import Colors from "@dynatrace/strato-design-tokens/colors";

import {
  useAllProfilesScope,
  useEffectiveRegistry,
  useProfiles,
} from "../lib/config/ProfileContext";
import { useFlowStatus } from "../lib/config/FlowStatus";
import { describeMatcher, labelsFromRoles } from "../lib/config/matcherText";
import { profileColor } from "../lib/config/profileColor";
import { nextStep } from "../lib/deploy/nextStep";
import { useAllRules } from "../lib/config/useAllRules";
import { severityCounts } from "../lib/fleet/severityCounts";
import { SeverityLadder } from "./SeverityLadder";

/** The banner for the All profiles scope: the severity motif, and a one-line summary. */
const AllProfilesBanner = ({ profileCount }: { profileCount: number }) => {
  const { registry } = useEffectiveRegistry();
  const { data } = useAllRules(registry);
  const counts = severityCounts((data ?? []).flatMap((p) => p.rules));
  return (
    <Flex
      alignItems="center"
      gap={24}
      flexWrap="wrap"
      style={{ flex: "1 1 auto", minWidth: 0 }}
    >
      <Flex alignItems="center" gap={16}>
        <SeverityLadder />
        <Flex flexDirection="column" gap={2}>
          <Heading level={4}>All profiles</Heading>
          <Text>
            {profileCount} profile{profileCount === 1 ? "" : "s"}
            {data === null
              ? ""
              : `, ${counts.total} rule${counts.total === 1 ? "" : "s"}`}
            . Choose one on the left to edit it.
          </Text>
        </Flex>
      </Flex>
    </Flex>
  );
};

/**
 * The banner above the profile screens (Rules, Pipeline, Validate): which profile the screen is
 * about, what it matches in plain words, where it stands (rules, pipeline, route) and the one thing
 * to do next, as a button. It is tinted in the profile's own colour with a thick edge, so it is
 * always clear which profile an edit or a deploy applies to. The profile itself is chosen in the
 * list on the left.
 */
export const TopBar = () => {
  const { profiles, profileId, profile } = useProfiles();
  const { allProfiles, setAllProfiles } = useAllProfilesScope();
  const { registry } = useEffectiveRegistry();
  const { steps, deploy, route, enabledRules } = useFlowStatus();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const color = allProfiles
    ? {
        accent: Colors.Border.Neutral.Default,
        tint: "transparent",
      }
    : profileColor(
        profileId,
        profiles.map((p) => p.id),
      );

  const matcher = registry?.routeMatcher.trim();
  const plainMatcher = profile.catchAll
    ? "Every event no other profile takes"
    : matcher !== undefined && matcher !== ""
      ? describeMatcher(matcher, labelsFromRoles(registry?.roles ?? []))
      : null;

  // The one thing to do next, as in the notices; hidden on Pipeline, where it is all in front of you.
  const step = nextStep({
    kind: deploy?.kind ?? null,
    route,
    enabledRules,
  });
  const showStep = step !== null && pathname !== "/pipeline";

  return (
    <div
      style={{
        position: "sticky",
        top: 0,
        zIndex: 10,
        background: `linear-gradient(${color.tint}, ${color.tint}), ${Colors.Background.Surface.Default}`,
        borderBottom: `1px solid ${Colors.Border.Neutral.Default}`,
        borderLeft: `8px solid ${color.accent}`,
        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.08)",
      }}
    >
      <Flex
        alignItems="center"
        gap={16}
        flexWrap="wrap"
        paddingX={24}
        paddingY={16}
      >
        {allProfiles ? (
          <AllProfilesBanner profileCount={profiles.length} />
        ) : (
          <>
            {profiles.length > 1 && (
              <Button variant="default" onClick={() => setAllProfiles(true)}>
                &larr; All profiles
              </Button>
            )}
            <Flex
              flexDirection="column"
              gap={4}
              style={{ flex: "1 1 320px", minWidth: 0 }}
            >
              <Flex alignItems="center" gap={8} flexWrap="wrap">
                <Heading level={4}>{profile.name}</Heading>
                {profile.catchAll && (
                  <Chip color="primary" size="condensed">
                    Catch-all
                  </Chip>
                )}
              </Flex>
              <span title={matcher}>
                <Text>
                  <Strong>Matches:</Strong>{" "}
                  {plainMatcher ??
                    (matcher === "" || matcher === undefined ? (
                      "(not set)"
                    ) : (
                      <TextEllipsis truncationMode="middle">
                        {matcher}
                      </TextEllipsis>
                    ))}
                </Text>
              </span>
            </Flex>

            <Flex alignItems="center" gap={8} flexWrap="wrap">
              {steps.rules && (
                <Chip color={steps.rules.tone} size="default">
                  {steps.rules.label}
                </Chip>
              )}
              {steps.pipeline && (
                <Chip color={steps.pipeline.tone} size="default">
                  Pipeline: {steps.pipeline.label}
                </Chip>
              )}
              {deploy && deploy.kind !== "in-sync" && (
                <Chip color={deploy.tone} size="default">
                  {deploy.label}
                </Chip>
              )}
              {registry?.routeMatcher.trim() === "true" &&
                !profile.catchAll && (
                  <Chip color="warning" size="default">
                    Takes over other routes: narrow it
                  </Chip>
                )}
              {showStep && step && (
                <span title={`${step.title}. ${step.body}`}>
                  <Button
                    variant="accent"
                    color={step.tone === "critical" ? "critical" : "primary"}
                    onClick={() => navigate(step.action.to)}
                  >
                    {step.action.label}
                  </Button>
                </span>
              )}
            </Flex>
          </>
        )}
      </Flex>
    </div>
  );
};
