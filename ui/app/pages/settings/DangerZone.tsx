import { errorText } from "../../lib/errorText";
import React, { useMemo, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Checkbox, TextInput } from "@dynatrace/strato-components/forms";
import { Chip, ProgressCircle } from "@dynatrace/strato-components/content";
import { Modal } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { resetAppState } from "../../lib/config/appReset";
import { Prose } from "../../components/Prose";
import { AppTable } from "../../components/AppTable";
import { useFlowStatus } from "../../lib/config/FlowStatus";
import { useFleetData } from "../../lib/config/FleetData";
import { listProfiles } from "../../lib/config/profiles";
import { filterByProfileName } from "../../lib/fleet/fleet";
import { uninstallPipeline } from "../../lib/deploy/uninstall";
import { describeRouteState } from "../../lib/deploy/routing";
import { StatusLine, type StatusMessage } from "../../components/StatusLine";
import { ClearRulesDialog } from "./ClearRulesDialog";
import { resetBlockedMessage, resetMessage } from "./resetMessage";
import type { RoleRegistry } from "../../lib/types/registry";

const CONFIRM_WORD = "RESET";

interface Row {
  id: string;
  name: string;
  pipelineCustomId: string;
  deployed: boolean;
  routeIsLive: boolean;
}

/** A profile's deploy state plus its rule counts, for the table; `ruleTotal` is null until read. */
interface ResetRow extends Row {
  ruleTotal: number | null;
  ruleEnabled: number;
  ruleReadFailed: boolean;
}

/**
 * Everything that forgets the app's configuration: a profile's rules and the full reset (which can
 * also remove the pipelines and routes). Uninstalling one profile's pipeline lives on the Pipeline
 * screen, next to the pipeline itself.
 */
export const DangerZone = ({ registry }: { registry: RoleRegistry }) => {
  const { refresh: refreshFlowStatus } = useFlowStatus();
  const [resetOpen, setResetOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [working, setWorking] = useState(false);
  const [alsoUninstall, setAlsoUninstall] = useState(true);
  const [message, setMessage] = useState<StatusMessage | null>(null);
  const [query, setQuery] = useState("");
  const [clearTarget, setClearTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [clearNote, setClearNote] = useState<StatusMessage | null>(null);
  // One read for every profile's rules, instead of one per row.
  const { rules: allRules, refetchRules } = useFleetData();

  const profiles = useMemo(() => listProfiles(registry), [registry]);

  // Whether each profile's pipeline is deployed and its route live, from the shared tenant read.
  const { tenant } = useFleetData();
  const rows: Row[] | null = useMemo(() => {
    if (!tenant) return null;
    return profiles.map((p) => {
      const customId = p.isDefault
        ? registry.pipelineCustomId
        : (registry.profiles?.find((x) => x.id === p.id)?.pipelineCustomId ??
          "");
      const objectId = tenant.pipelines?.get(customId);
      const state =
        objectId && tenant.routing
          ? describeRouteState(tenant.routing, objectId).state
          : null;
      return {
        id: p.id,
        name: p.name,
        pipelineCustomId: customId,
        deployed: Boolean(objectId),
        routeIsLive: state === "live",
      };
    });
  }, [profiles, registry, tenant]);

  const deployedCount = rows?.filter((r) => r.deployed).length ?? 0;

  const tableRows: ResetRow[] = useMemo(
    () =>
      filterByProfileName(
        (rows ?? []).map((row) => {
          const read = allRules?.find((x) => x.profileId === row.id);
          return {
            ...row,
            ruleTotal: read && !read.failed ? read.rules.length : null,
            ruleEnabled:
              read && !read.failed
                ? read.rules.filter((r) => r.enabled).length
                : 0,
            ruleReadFailed: read?.failed ?? false,
          };
        }),
        query,
      ),
    [rows, allRules, query],
  );
  const clearTotal =
    tableRows.find((r) => r.id === clearTarget?.id)?.ruleTotal ?? 0;

  const columns: DataTableColumnDef<ResetRow>[] = useMemo(
    () => [
      {
        id: "name",
        header: "Profile",
        accessor: "name",
        cell: ({ rowData }: { rowData: ResetRow }) => (
          <Flex flexDirection="column" gap={2}>
            <Strong>{rowData.name}</Strong>
            <Text>{rowData.pipelineCustomId}</Text>
          </Flex>
        ),
      },
      {
        id: "rules",
        header: "Rules",
        accessor: (row: ResetRow) => row.ruleTotal ?? -1,
        alignment: "right" as const,
        cell: ({ rowData }: { rowData: ResetRow }) => (
          <Text>
            {rowData.ruleReadFailed
              ? "Could not read"
              : rowData.ruleTotal === null
                ? "..."
                : rowData.ruleTotal === 0
                  ? "No rules"
                  : `${rowData.ruleTotal} (${rowData.ruleEnabled} enabled)`}
          </Text>
        ),
      },
      {
        id: "status",
        header: "Pipeline and route",
        accessor: (row: ResetRow) =>
          row.routeIsLive ? "Route live" : row.deployed ? "Deployed" : "",
        cell: ({ rowData }: { rowData: ResetRow }) => (
          <Flex alignItems="center" gap={8} flexWrap="wrap">
            <Chip
              color={rowData.deployed ? "success" : "neutral"}
              size="condensed"
            >
              {rowData.deployed ? "Pipeline deployed" : "Not deployed"}
            </Chip>
            {rowData.routeIsLive && (
              <Chip color="warning" size="condensed">
                Route live
              </Chip>
            )}
          </Flex>
        ),
      },
      {
        id: "actions",
        header: "",
        accessor: "id",
        alignment: "right" as const,
        cell: ({ rowData }: { rowData: ResetRow }) => (
          <Button
            variant="emphasized"
            color="critical"
            disabled={!rowData.ruleTotal}
            onClick={() => {
              setClearNote(null);
              setClearTarget({ id: rowData.id, name: rowData.name });
            }}
          >
            Delete all rules...
          </Button>
        ),
      },
    ],
    [],
  );

  const reset = async () => {
    setWorking(true);
    setMessage(null);
    try {
      // Pipelines first: once the settings are gone the app no longer knows their names.
      const removed: string[] = [];
      if (alsoUninstall) {
        for (const row of rows?.filter((r) => r.deployed) ?? []) {
          try {
            await uninstallPipeline(row.pipelineCustomId);
            removed.push(row.name);
          } catch (e) {
            setMessage(resetBlockedMessage(row.name, errorText(e), removed));
            refreshFlowStatus();
            return;
          }
        }
      }
      const outcome = await resetAppState(profiles.map((p) => p.id));
      setMessage(resetMessage(outcome, removed));
      setResetOpen(false);
      setConfirmText("");
      refreshFlowStatus();
    } catch (e) {
      setMessage({
        ok: false,
        text: errorText(e),
      });
    } finally {
      setWorking(false);
    }
  };

  return (
    <Flex flexDirection="column" gap={12}>
      <Heading level={3}>Remove and reset</Heading>
      <Prose>
        Two things live here: delete one profile&apos;s rules and keep the
        profile, or reset the app and forget everything it has stored. Taking a
        profile&apos;s pipeline and route out of the tenant while keeping its
        rules is on the Pipeline screen.
      </Prose>

      <Heading level={4}>Per profile</Heading>
      {rows === null ? (
        <Flex alignItems="center" gap={8}>
          <ProgressCircle />
          <Paragraph>Checking what is deployed...</Paragraph>
        </Flex>
      ) : (
        <Flex flexDirection="column" gap={8}>
          <TextInput
            value={query}
            onChange={setQuery}
            placeholder="Filter by profile name"
            aria-label="Filter profiles by name"
          />
          {clearNote && <StatusLine message={clearNote} small />}
          <AppTable data={tableRows} columns={columns} fullWidth>
            <AppTable.Pagination
              defaultPageSize={10}
              pageSizeOptions={[10, 25, 50]}
            />
          </AppTable>
          {query.trim() !== "" && (
            <Text>
              Showing {tableRows.length} of {profiles.length} profiles.
            </Text>
          )}
        </Flex>
      )}
      <ClearRulesDialog
        target={clearTarget}
        total={clearTotal}
        onClose={() => setClearTarget(null)}
        onDone={(note) => {
          setClearNote(note);
          void refetchRules();
        }}
      />

      <Heading level={4}>Reset the app</Heading>
      <Prose>
        Returns the app to a fresh install. It deletes everything stored in the
        app (the label mapping, every profile and every rule set) and, if you
        tick the option, the pipelines and routes the app deployed in the
        tenant. It does not change events that were already processed, and it
        never touches pipelines or routes it did not create.
      </Prose>
      <Flex>
        <Button
          variant="accent"
          color="critical"
          disabled={working}
          onClick={() => setResetOpen(true)}
        >
          Reset the app...
        </Button>
      </Flex>

      {message && <StatusLine message={message} />}

      <Modal
        title="Reset the app?"
        show={resetOpen}
        size="small"
        onDismiss={() => !working && setResetOpen(false)}
        footer={
          <Flex gap={8}>
            <Button
              variant="accent"
              color="critical"
              disabled={
                working || confirmText.trim().toUpperCase() !== CONFIRM_WORD
              }
              onClick={() => void reset()}
            >
              {working ? "Resetting..." : "Reset everything"}
            </Button>
            <Button
              variant="emphasized"
              disabled={working}
              onClick={() => setResetOpen(false)}
            >
              Cancel
            </Button>
          </Flex>
        }
      >
        <Flex flexDirection="column" gap={12}>
          <Text>
            <Strong>In the app, deleted for good:</Strong>
          </Text>
          <Text>- The label mapping and every profile&apos;s settings.</Text>
          <Text>
            - All {profiles.length} profile{profiles.length === 1 ? "" : "s"}{" "}
            and their rules.
          </Text>
          <Text>
            <Strong>In the tenant:</Strong>{" "}
            {deployedCount === 0
              ? "nothing to remove, the app has no deployed pipeline."
              : "choose below whether the pipelines and routes the app deployed are removed too."}
          </Text>
          {deployedCount > 0 && (
            <Checkbox value={alsoUninstall} onChange={setAlsoUninstall}>
              Also remove the {deployedCount} deployed pipeline
              {deployedCount === 1 ? "" : "s"} and{" "}
              {deployedCount === 1 ? "its route" : "their routes"} from the
              tenant (recommended)
            </Checkbox>
          )}
          <Text>
            <Strong>Never touched:</Strong> severities already written, other
            teams&apos; routes and pipelines, and your backup files.
          </Text>
          {deployedCount > 0 && !alsoUninstall && (
            <Flex gap={8} alignItems="center">
              <CriticalIcon />
              <Text>
                {deployedCount === 1 ? "It keeps" : "They keep"} running with
                nothing in the app pointing at{" "}
                {deployedCount === 1 ? "it" : "them"}, and events still get the
                old severities.
              </Text>
            </Flex>
          )}
          <Flex flexDirection="column" gap={2}>
            <Paragraph>
              Type <Strong>{CONFIRM_WORD}</Strong> to confirm
            </Paragraph>
            <TextInput
              value={confirmText}
              onChange={setConfirmText}
              placeholder={CONFIRM_WORD}
            />
          </Flex>
        </Flex>
      </Modal>
    </Flex>
  );
};
