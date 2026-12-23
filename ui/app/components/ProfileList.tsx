import React, { useMemo, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { SearchInput } from "@dynatrace/strato-components/forms";
import { HealthIndicator } from "@dynatrace/strato-components/content";
import { CheckmarkIcon } from "@dynatrace/strato-icons";
import Colors from "@dynatrace/strato-design-tokens/colors";

import { NavRow } from "./NavList";
import { useAllProfilesScope, useProfiles } from "../lib/config/ProfileContext";
import { useFleetData } from "../lib/config/FleetData";
import { useProfileStatuses } from "../lib/config/useProfileStatuses";
import {
  PROFILE_STATUS_LABEL,
  type ProfileStatusKey,
} from "../lib/fleet/fleet";

const DOT: Record<
  ProfileStatusKey,
  "ideal" | "good" | "neutral" | "warning" | "critical"
> = {
  loading: "neutral",
  live: "good",
  deployed: "neutral",
  "not-routed": "neutral",
  "no-access": "warning",
  "not-deployed": "warning",
  outdated: "warning",
  "changes-pending": "warning",
  shadowed: "critical",
};

/** The mark beside a profile: a green tick only when it is live, Strato's own warning and critical
 * icons where something needs attention, and a plain neutral dot for everything quiet (deployed but
 * not routed, still loading). Tick versus dot differ in shape, not just colour. */
const StatusMark = ({ status }: { status: ProfileStatusKey }) => {
  const label = PROFILE_STATUS_LABEL[status];
  if (status === "live")
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        style={{ display: "inline-flex", color: Colors.Text.Success.Default }}
      >
        <CheckmarkIcon />
      </span>
    );
  if (DOT[status] === "warning" || DOT[status] === "critical")
    return (
      <HealthIndicator status={DOT[status]} visual="icon" aria-label={label} />
    );
  return <HealthIndicator status="neutral" aria-label={label} />;
};

/**
 * The list of profiles on the left of the profile-scoped screens (Rules, Pipeline, Results): the
 * one place to choose what to work on, with search for when there are many. "All profiles" shows
 * every profile together where the screen supports it. Strato has no list-navigation component, so
 * this is built from Strato text, form and status components and design tokens.
 */
export const ProfileList = () => {
  const { profiles, profileId, setProfileId } = useProfiles();
  const { allProfiles, setAllProfiles } = useAllProfilesScope();
  const statuses = useProfileStatuses();
  const { rules: allRules } = useFleetData();
  const ruleCount = new Map(
    (allRules ?? []).map((r) => [
      r.profileId,
      r.failed ? null : r.rules.length,
    ]),
  );
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q === ""
      ? profiles
      : profiles.filter((p) => p.name.toLowerCase().includes(q));
  }, [profiles, query]);

  return (
    <Flex flexDirection="column" gap={12} padding={16} as="nav">
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder="Search profiles"
        aria-label="Search profiles"
      />
      <Flex flexDirection="column" gap={2}>
        {profiles.length > 1 && (
          <NavRow selected={allProfiles} onClick={() => setAllProfiles(true)}>
            <Text textStyle="base-emphasized">All profiles</Text>
          </NavRow>
        )}
        {shown.map((p) => {
          const status = statuses.get(p.id) ?? "loading";
          return (
            <NavRow
              key={p.id}
              selected={!allProfiles && p.id === profileId}
              onClick={() => setProfileId(p.id)}
            >
              <Text style={{ minWidth: 0 }}>{p.name}</Text>
              <Flex alignItems="center" gap={8}>
                {ruleCount.get(p.id) != null && (
                  <Text
                    style={{ color: Colors.Text.Neutral.Subdued }}
                    title="Rules in this profile"
                  >
                    {ruleCount.get(p.id)}
                  </Text>
                )}
                <StatusMark status={status} />
              </Flex>
            </NavRow>
          );
        })}
        {shown.length === 0 && <Text>No profile matches.</Text>}
      </Flex>
    </Flex>
  );
};
