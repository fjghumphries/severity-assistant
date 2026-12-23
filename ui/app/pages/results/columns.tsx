import React from "react";

import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";

import { SeverityBadge } from "../../components/SeverityBadge";
import type { DetectorRow, TransitionRow } from "../../lib/monitor/derive";

/** The plain "Events" count column, and the same with a bar scaled to the table's largest value. */
export const EVENTS_COLUMN = {
  id: "events",
  header: "Events",
  accessor: "events",
} as const;
export const EVENTS_METER_COLUMN = {
  ...EVENTS_COLUMN,
  columnType: "meterbar",
  config: { max: "data-max" },
} as const;

/** Severity as it was and as it is, shown as badges: "Arrived as" -> "Set to" on Validate, "Today"
 * -> "With current rules" for the simulation. */
export const transitionColumns = (
  fromHeader: string,
  toHeader: string,
): DataTableColumnDef<TransitionRow>[] => [
  {
    id: "from",
    header: fromHeader,
    accessor: (row) => row.from ?? "",
    cell: ({ rowData }) => <SeverityBadge severity={rowData.from} />,
  },
  {
    id: "to",
    header: toHeader,
    accessor: (row) => row.to ?? "",
    cell: ({ rowData }) => <SeverityBadge severity={rowData.to} />,
  },
  EVENTS_COLUMN,
];

export const detectorColumns: DataTableColumnDef<DetectorRow>[] = [
  { id: "detector", header: "Anomaly detector", accessor: "detector" },
  EVENTS_METER_COLUMN,
  { id: "processed", header: "Processed", accessor: "processed" },
  { id: "modified", header: "Modified", accessor: "modified" },
  { id: "unmatched", header: "No rule matched", accessor: "unmatched" },
];
