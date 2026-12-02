import React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Button } from "@dynatrace/strato-components/buttons";

import { needsSetup } from "../lib/config/firstRun";
import { useFlowStatus } from "../lib/config/FlowStatus";
import {
  useAllProfilesScope,
  useProfiles,
  useSharedRegistry,
} from "../lib/config/ProfileContext";
import { Notice } from "./Notice";
import { nextStep } from "../lib/deploy/nextStep";

/**
 * Tells the user what is still unfinished before their saved rules affect any event, and the one
 * thing to do about it. Shown on every screen except Pipeline, where the deploy and route controls
 * are already in front of them. See lib/deploy/nextStep.ts for the cases.
 */
export const DeployBanner = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { deploy, route, enabledRules } = useFlowStatus();
  const { registry } = useSharedRegistry();
  const { allProfiles } = useAllProfilesScope();
  const { profiles, profile } = useProfiles();

  // Until the labels are set up there is nothing to deploy; the Finish setup banner is the one notice.
  // The Profiles screen lists every profile's own status, so a banner about one of them has no place
  // there: it would not even say which.
  if (
    pathname === "/pipeline" ||
    pathname.startsWith("/profiles") ||
    allProfiles ||
    needsSetup(registry)
  )
    return null;
  const step = nextStep({
    kind: deploy?.kind ?? null,
    route,
    enabledRules,
  });
  if (!step) return null;
  // On the profile screens the banner above shows this, with the same next step as a button.
  if (pathname.startsWith("/rules") || pathname.startsWith("/results"))
    return null;

  return (
    <Flex paddingX={24} paddingTop={16}>
      <Notice
        tone={step.tone}
        title={
          profiles.length > 1 ? `${profile.name}: ${step.title}` : step.title
        }
        action={
          <Button
            variant="emphasized"
            color={step.tone === "critical" ? "critical" : "primary"}
            onClick={() => navigate(step.action.to)}
          >
            {step.action.label}
          </Button>
        }
      >
        {step.body}
      </Notice>
    </Flex>
  );
};
