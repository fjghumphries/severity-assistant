import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Code, Strong, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip, HealthIndicator } from "@dynatrace/strato-components/content";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { ArrowDownIcon, ArrowUpIcon } from "@dynatrace/strato-icons";

import { BudgetCell } from "../../components/BudgetCell";
import { describeMatcher, labelsFromRoles } from "../../lib/config/matcherText";
import { moveProfile, ordinal } from "../../lib/config/profileOrder";
import {
  effectiveRegistry,
  listProfiles,
  MAX_PROFILES,
} from "../../lib/config/profiles";
import type { RouteStateName } from "../../lib/deploy/routing";
import {
  profileIssue,
  PROFILE_STATUS_LABEL,
  type ProfileStatusKey,
} from "../../lib/fleet/fleet";
import type { RoleRegistry } from "../../lib/types/registry";
import type { FleetRow, Row } from "./profileRows";
import { ProfileRouteSwitch } from "./ProfileRouteSwitch";

const STATUS_TONE: Record<
  ProfileStatusKey,
  "neutral" | "success" | "warning" | "critical"
> = {
  loading: "neutral",
  "no-access": "warning",
  "not-deployed": "warning",
  deployed: "success",
  live: "success",
  outdated: "warning",
  "changes-pending": "warning",
  shadowed: "critical",
  "not-routed": "neutral",
};

interface ProfileColumnsInput {
  registry: RoleRegistry | null;
  /** Rows in the table (the limit check uses the count before filtering). */
  profileCount: number;
  /** The drafted profiles with their order, for the move buttons. */
  orderRegistry: RoleRegistry | null;
  moveRow: (id: string, delta: -1 | 1) => void;
  overlapIds: Set<string>;
  pipelines: Map<string, string> | null;
  savedMatcherOf: (row: Row) => string;
  routeStateOf: (
    pipelineCustomId: string,
    matcher: string,
  ) => RouteStateName | null;
  savedCatchAll: string | null;
  pendingProfiles: Set<string>;
  refreshFlowStatus: () => void;
  setProfileId: (id: string) => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
}

/** The Profiles table's column definitions. */
export function useProfileColumns({
  registry,
  profileCount,
  orderRegistry,
  moveRow,
  overlapIds,
  pipelines,
  savedMatcherOf,
  routeStateOf,
  savedCatchAll,
  pendingProfiles,
  refreshFlowStatus,
  setProfileId,
  onEdit,
  onDuplicate,
  onRemove,
}: ProfileColumnsInput): DataTableColumnDef<FleetRow>[] {
  const navigate = useNavigate();
  const matcherLabels = useMemo(
    () => labelsFromRoles(registry?.roles ?? []),
    [registry],
  );
  const onlyOneProfile = listProfiles(registry).length <= 1;

  return useMemo(
    () => [
      {
        id: "order",
        width: "content",
        header: "Order",
        accessor: (row: FleetRow) => row.order,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex alignItems="center" gap={4} style={{ whiteSpace: "nowrap" }}>
            <span style={{ minWidth: 44 }}>
              <Text>
                {rowData.catchAll ? "Last" : ordinal(rowData.order + 1)}
              </Text>
            </span>
            {!rowData.catchAll && (
              <>
                <Button
                  size="condensed"
                  aria-label={`Move ${rowData.name || "profile"} up`}
                  disabled={moveProfile(orderRegistry, rowData.id, -1) === null}
                  onClick={() => moveRow(rowData.id, -1)}
                >
                  <Button.Prefix>
                    <ArrowUpIcon />
                  </Button.Prefix>
                </Button>
                <Button
                  size="condensed"
                  aria-label={`Move ${rowData.name || "profile"} down`}
                  disabled={moveProfile(orderRegistry, rowData.id, 1) === null}
                  onClick={() => moveRow(rowData.id, 1)}
                >
                  <Button.Prefix>
                    <ArrowDownIcon />
                  </Button.Prefix>
                </Button>
              </>
            )}
            {overlapIds.has(rowData.id) && (
              <span title="Its matcher may fit events another profile also matches. See the note above the table.">
                <Chip color="warning" size="condensed">
                  Overlaps
                </Chip>
              </span>
            )}
          </Flex>
        ),
      },
      {
        id: "name",
        header: "Profile",
        accessor: "name",
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex alignItems="center" gap={8}>
            <Strong>{rowData.name || "(unnamed)"}</Strong>
            {rowData.catchAll && (
              <Chip color="primary" size="condensed">
                Catch-all
              </Chip>
            )}
            {rowData.unsaved && (
              <Chip color="warning" size="condensed">
                Unsaved
              </Chip>
            )}
          </Flex>
        ),
      },
      {
        id: "matcher",
        header: "Matches",
        accessor: (row: FleetRow) =>
          row.catchAll
            ? "Every event no other profile takes"
            : (describeMatcher(row.matcher, matcherLabels) ??
              (row.matcher.trim() || "(matcher not set)")),
        cell: ({ rowData }: { rowData: FleetRow }) => {
          const m = rowData.matcher.trim();
          if (rowData.catchAll)
            return <Text>Every event no other profile takes</Text>;
          if (m === "") return <Text>(matcher not set)</Text>;
          const plain = describeMatcher(m, matcherLabels);
          // Wrapped, never cut off; the exact matcher is one hover away.
          return (
            <span title={m} style={{ whiteSpace: "normal" }}>
              {plain !== null ? <Text>{plain}</Text> : <Code>{m}</Code>}
            </span>
          );
        },
      },
      {
        id: "rules",
        header: "Rules",
        accessor: (row: FleetRow) => row.ruleCount ?? -1,
        alignment: "right" as const,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Text>
            {rowData.ruleCountFailed
              ? "Could not read"
              : rowData.ruleCount === null
                ? "..."
                : `${rowData.ruleCount} rule${rowData.ruleCount === 1 ? "" : "s"}`}
          </Text>
        ),
      },
      {
        id: "room",
        width: "content",
        header: "Room used",
        accessor: (row: FleetRow) =>
          row.budget?.kind === "used" ? row.budget.percent : -1,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <BudgetCell budget={rowData.budget} />
        ),
      },
      {
        id: "status",
        header: "Status",
        accessor: (row: FleetRow) => PROFILE_STATUS_LABEL[row.status],
        cell: ({ rowData }: { rowData: FleetRow }) =>
          rowData.status === "loading" ? (
            <Text>...</Text>
          ) : (
            <Flex alignItems="center" gap={8} flexWrap="wrap">
              <Chip color={STATUS_TONE[rowData.status]} size="condensed">
                {PROFILE_STATUS_LABEL[rowData.status]}
              </Chip>
            </Flex>
          ),
      },
      {
        id: "route",
        width: "content",
        header: "Route",
        accessor: (row: FleetRow) => row.status === "live",
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <ProfileRouteSwitch
            profileName={rowData.name}
            pipelineObjectId={pipelines?.get(rowData.pipelineCustomId) ?? null}
            matcher={savedMatcherOf(rowData)}
            routeDescription={
              registry
                ? effectiveRegistry(registry, rowData.id).routeDescription
                : undefined
            }
            catchAll={savedCatchAll === rowData.id}
            route={routeStateOf(
              rowData.pipelineCustomId,
              savedMatcherOf(rowData),
            )}
            upToDate={!pendingProfiles.has(rowData.id)}
            pipelines={pipelines}
            onChanged={refreshFlowStatus}
          />
        ),
      },
      {
        id: "issue",
        header: "Main issue",
        accessor: (row: FleetRow) => profileIssue(row)?.text ?? "",
        minWidth: 320,
        cell: ({ rowData }: { rowData: FleetRow }) => {
          const issue = profileIssue(rowData);
          if (!issue) return <Text>-</Text>;
          // Wrapped, never cut off: the text is the whole point of the column.
          return (
            <span title={issue.text} style={{ whiteSpace: "normal" }}>
              <HealthIndicator status={issue.tone}>
                <HealthIndicator.Label>{issue.text}</HealthIndicator.Label>
              </HealthIndicator>
            </span>
          );
        },
      },
      {
        id: "actions",
        width: "content",
        header: "",
        accessor: (row: FleetRow) => row.id,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex gap={8}>
            <Button
              variant="accent"
              color="primary"
              disabled={rowData.unsaved}
              onClick={() => {
                setProfileId(rowData.id);
                navigate("/rules");
              }}
            >
              Open
            </Button>
            <Button variant="emphasized" onClick={() => onEdit(rowData.id)}>
              Edit
            </Button>
            <span
              title={
                rowData.unsaved
                  ? "Save the profile first: only saved rules can be copied"
                  : profileCount >= MAX_PROFILES
                    ? `A tenant is limited to ${MAX_PROFILES} profiles`
                    : undefined
              }
            >
              <Button
                variant="emphasized"
                disabled={rowData.unsaved || profileCount >= MAX_PROFILES}
                onClick={() => onDuplicate(rowData.id)}
              >
                Duplicate...
              </Button>
            </span>
            <span
              title={
                onlyOneProfile
                  ? "It is the only profile: create another before removing it"
                  : undefined
              }
            >
              <Button
                variant="emphasized"
                color="critical"
                disabled={onlyOneProfile}
                onClick={() => onRemove(rowData.id)}
              >
                Remove
              </Button>
            </span>
          </Flex>
        ),
      },
    ],
    [
      navigate,
      setProfileId,
      matcherLabels,
      onlyOneProfile,
      orderRegistry,
      moveRow,
      overlapIds,
      profileCount,
      pipelines,
      savedMatcherOf,
      routeStateOf,
      registry,
      savedCatchAll,
      pendingProfiles,
      refreshFlowStatus,
      onEdit,
      onDuplicate,
      onRemove,
    ],
  );
}
