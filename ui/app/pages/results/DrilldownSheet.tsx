import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Sheet } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";

import { AppTable } from "../../components/AppTable";
import {
  bySource,
  eventNames,
  transitions,
  type NameRow,
  type SourceRow,
} from "../../lib/monitor/derive";
import type { MonitorRow } from "../../lib/monitor/query";
import type {
  SimulationResult,
  SkippedRule,
} from "../../lib/simulate/simulate";
import {
  EVENTS_COLUMN,
  EVENTS_METER_COLUMN,
  transitionColumns,
} from "./columns";

/** Which headline figure was clicked. */
export type DrilldownKind =
  "total" | "processed" | "modified" | "unmatched" | "simulated";

const SHEET_TITLES: Record<DrilldownKind, string> = {
  total: "Event names by volume",
  processed: "What decided the severity",
  modified: "Severity changes made by the app",
  unmatched: "Event names no rule matched",
  simulated: "What the current rules would change",
};

const EVENT_NAME_COLUMN = {
  id: "eventName",
  header: "Event name",
  accessor: "eventName",
} as const;

const nameColumns: DataTableColumnDef<NameRow>[] = [
  EVENT_NAME_COLUMN,
  EVENTS_METER_COLUMN,
];
const unmatchedColumns: DataTableColumnDef<NameRow>[] = [
  EVENT_NAME_COLUMN,
  EVENTS_COLUMN,
];
const sourceColumns: DataTableColumnDef<SourceRow>[] = [
  { id: "source", header: "Decided by", accessor: "source" },
  EVENTS_METER_COLUMN,
];
const modifiedColumns = transitionColumns("Arrived as", "Set to");
const simulatedColumns = transitionColumns("Today", "With current rules");
const skippedColumns: DataTableColumnDef<SkippedRule>[] = [
  { id: "name", header: "Rule", accessor: "name" },
  { id: "reason", header: "Why", accessor: "reason" },
];

/** The table behind a clicked headline figure, in a side sheet. */
export const DrilldownSheet = ({
  open,
  onClose,
  rows,
  sim,
}: {
  open: DrilldownKind | null;
  onClose: () => void;
  rows: MonitorRow[];
  sim: SimulationResult | null;
}) => (
  <Sheet
    title={open ? SHEET_TITLES[open] : ""}
    show={open !== null}
    onDismiss={onClose}
    actions={
      <Button variant="emphasized" onClick={onClose}>
        Close
      </Button>
    }
  >
    <Flex flexDirection="column" gap={16}>
      {open === "total" && (
        <AppTable
          data={eventNames(rows)}
          columns={nameColumns}
          sortable
          fullWidth
        />
      )}
      {open === "processed" && (
        <AppTable data={bySource(rows)} columns={sourceColumns} fullWidth />
      )}
      {open === "modified" && (
        <AppTable
          data={transitions(rows)}
          columns={modifiedColumns}
          sortable
          fullWidth
        />
      )}
      {open === "unmatched" && (
        <AppTable
          data={eventNames(rows, true)}
          columns={unmatchedColumns}
          sortable
          fullWidth
        />
      )}
      {open === "simulated" && sim && (
        <>
          <Text>
            {sim.changedEvents} of {sim.totalEvents} events would get a
            different severity ({sim.matchedEvents} matched a rule). Event-level
            only: a problem takes the most severe of its events.
          </Text>
          <AppTable
            data={sim.transitions.map((x) => ({
              from: x.from,
              to: x.to,
              events: x.count,
            }))}
            columns={simulatedColumns}
            sortable
            fullWidth
          />
          {sim.skippedRules.length > 0 && (
            <>
              <Heading level={4}>
                Rules not simulated ({sim.skippedRules.length})
              </Heading>
              <AppTable
                data={sim.skippedRules}
                columns={skippedColumns}
                fullWidth
              />
            </>
          )}
        </>
      )}
    </Flex>
  </Sheet>
);
