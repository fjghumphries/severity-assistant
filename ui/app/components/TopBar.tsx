import React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text, TextEllipsis } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import Colors from "@dynatrace/strato-design-tokens/colors";

import {
  useAllProfilesScope,
  useEffectiveRegistry,
  useProfiles,
} from "../lib/config/ProfileContext";
import { useFlowStatus } from "../lib/config/FlowStatus";
import { profileColor } from "../lib/config/profileColor";

/**
 * The strip above the profile-scoped screens (Rules, Pipeline, Results): which profile the screen
 * is about, what it takes and whether it is deployed. The profile itself is chosen in the list on
 * the left. A slim bar in the profile's own colour stays at the left edge, so it is always clear
 * which profile an edit or a deploy applies to.
 */
export const TopBar = () => {
  const { profiles, profileId, profile } = useProfiles();
  const { allProfiles } = useAllProfilesScope();
  const { registry } = useEffectiveRegistry();
  const matcher = registry?.routeMatcher.trim();
  const { deploy } = useFlowStatus();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // The chip is also the way to the Pipeline screen when something is waiting to be deployed.
  const goToPipeline = deploy?.pending && pathname !== "/pipeline";
  const color = allProfiles
    ? { accent: Colors.Border.Neutral.Default }
    : profileColor(
        profileId,
        profiles.map((p) => p.id),
      );

  return (
    <div
      style={{
        position: "sticky",
        top: 0,
        zIndex: 10,
        background: Colors.Background.Surface.Default,
        borderBottom: `1px solid ${Colors.Border.Neutral.Default}`,
        borderLeft: `4px solid ${color.accent}`,
      }}
    >
      <Flex
        alignItems="center"
        gap={16}
        flexWrap="wrap"
        paddingX={24}
        paddingY={8}
      >
        {allProfiles ? (
          <Text>Showing every profile. Choose one on the left to edit it.</Text>
        ) : (
          <>
            <Text textStyle="base-emphasized">{profile.name}</Text>
            {matcher !== undefined && (
              <Flex
                alignItems="center"
                gap={8}
                style={{ flex: "1 1 200px", minWidth: 0 }}
              >
                <Text textStyle="small" style={{ flex: "none" }}>
                  Takes
                </Text>
                <Text style={{ minWidth: 0 }}>
                  {matcher === "true" ? (
                    "every event"
                  ) : (
                    <TextEllipsis truncationMode="middle">
                      {matcher}
                    </TextEllipsis>
                  )}
                </Text>
              </Flex>
            )}
            <Flex alignItems="center" gap={8} style={{ marginLeft: "auto" }}>
              {matcher === "true" && (
                <Chip color="warning" size="condensed">
                  Takes over other routes: narrow it in{" "}
                  {profileId === "default" ? "Settings" : "Profiles"}
                </Chip>
              )}
              {deploy &&
                (goToPipeline ? (
                  <button
                    type="button"
                    onClick={() => navigate("/pipeline")}
                    title="Review and deploy on the Pipeline screen"
                    style={{ all: "unset", cursor: "pointer" }}
                  >
                    <Chip color={deploy.tone} size="condensed">
                      {deploy.label} &rarr;
                    </Chip>
                  </button>
                ) : (
                  <Chip color={deploy.tone} size="condensed">
                    {deploy.label}
                  </Chip>
                ))}
            </Flex>
          </>
        )}
      </Flex>
    </div>
  );
};
