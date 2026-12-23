import React, { useMemo, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip, ProgressCircle } from "@dynatrace/strato-components/content";
import { FilterBar } from "@dynatrace/strato-components/filters";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";

import Colors from "@dynatrace/strato-design-tokens/colors";
import { AppTable } from "../../components/AppTable";
import { KpiCard } from "../../components/KpiCard";
import { QuickTabs } from "../../components/QuickTabs";
import { PageHeader } from "../../components/PageHeader";
import { RuleSeverity, severityText } from "../../components/SeverityBadge";
import { SEVERITY_LEVELS } from "../../lib/severity";
import {
  readStrings,
  readText,
  searchFilterItem,
  selectFilterItem,
} from "../../components/fleetFilters";
import {
  useProfiles,
  useSharedRegistry,
} from "../../lib/config/ProfileContext";
import { profileColor } from "../../lib/config/profileColor";
import { useFleetData } from "../../lib/config/FleetData";
import { useAnomalyDetectors } from "../../lib/queries/useAnomalyDetectors";
import {
  BY_VALUE,
  filterRuleRows,
  flattenRules,
  hasRuleFilters,
  inRuleTab,
  labelValueOptions,
  NO_RULE_FILTERS,
  ruleKpis,
  ruleTabCounts,
  type RuleTab,
  type RuleFilters,
  type RuleRow,
} from "../../lib/fleet/fleet";
import { useDetectorNameLookup } from "../../lib/queries/useDetectorNameLookup";
import { Notice } from "../../components/Notice";

/**
 * The "All profiles" scope of the Rules screen: every rule and exception of every profile in one
 * table, for an admin who wants to audit across profiles ("how is this detector treated
 * everywhere?", "who has a Tier = Production exception?"). Read-only on purpose: editing happens
 * one profile at a time, where deploy state and the rest of the context are. A row's button
 * switches the screen to that profile.
 */
export const AllRulesView = ({
  onEdit,
}: {
  onEdit: (profileId: string) => void;
}) => {
  const { registry, isLoading, isError, error } = useSharedRegistry();
  const { profiles } = useProfiles();
  const { rules: data } = useFleetData();
  const {
    detectors,
    isLoading: detectorsLoading,
    error: detectorsError,
  } = useAnomalyDetectors();
  const detectorsReadable = !detectorsLoading && detectorsError === undefined;
  const detectorName = useDetectorNameLookup(detectors, detectorsReadable);
  const [filters, setFilters] = useState<RuleFilters>(NO_RULE_FILTERS);

  const rows = useMemo(
    () => (registry && data ? flattenRules(data, registry, detectorName) : []),
    [registry, data, detectorName],
  );
  const [tab, setTab] = useState<RuleTab>("all");
  const shown = useMemo(
    () => filterRuleRows(rows, filters).filter((r) => inRuleTab(r, tab)),
    [rows, filters, tab],
  );
  const tabCounts = useMemo(() => ruleTabCounts(rows), [rows]);
  const labelOptions = useMemo(
    () => (registry ? labelValueOptions(rows, registry) : []),
    [rows, registry],
  );
  const kpis = useMemo(() => ruleKpis(rows), [rows]);
  const failed = useMemo(
    () => (data ?? []).filter((p) => p.failed).map((p) => p.profileName),
    [data],
  );
  const profileIds = useMemo(() => profiles.map((p) => p.id), [profiles]);

  const columns: DataTableColumnDef<RuleRow>[] = useMemo(
    () => [
      {
        id: "severity",
        header: "Severity",
        accessor: (row: RuleRow) =>
          row.severity === BY_VALUE ? "By value" : severityText(row.severity),
        cell: ({ rowData }: { rowData: RuleRow }) => (
          <RuleSeverity
            ruleType={rowData.rule.rule_type}
            severity={rowData.rule.severity}
            thresholdBounds={rowData.rule.threshold_bounds}
          />
        ),
      },
      {
        id: "profile",
        header: "Profile",
        accessor: "profileName",
        cell: ({ rowData }: { rowData: RuleRow }) => (
          <Flex alignItems="center" gap={8}>
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: profileColor(rowData.profileId, profileIds).accent,
              }}
            />
            <Strong>{rowData.profileName}</Strong>
          </Flex>
        ),
      },
      {
        id: "target",
        header: "Applies to",
        accessor: "target",
        cell: ({ rowData }: { rowData: RuleRow }) => (
          <span title={rowData.target}>
            <Text>{rowData.target}</Text>
          </span>
        ),
      },
      {
        id: "kind",
        header: "Kind",
        accessor: "kind",
        cell: ({ rowData }: { rowData: RuleRow }) => (
          <Flex alignItems="center" gap={8}>
            <Chip
              color={rowData.kind === "rule" ? "neutral" : "primary"}
              size="condensed"
            >
              {rowData.kind === "rule" ? "Rule" : "Exception"}
            </Chip>
            {!rowData.rule.enabled && (
              <Chip color="warning" size="condensed">
                Off
              </Chip>
            )}
          </Flex>
        ),
      },
      {
        id: "conditions",
        header: "When labels are",
        accessor: (row: RuleRow) => row.conditions || "-",
      },
      {
        id: "open",
        header: "",
        accessor: (row: RuleRow) => row.key,
        cell: ({ rowData }: { rowData: RuleRow }) => (
          <Button
            variant="default"
            size="condensed"
            aria-label={`Edit in ${rowData.profileName}`}
            title={`Edit in ${rowData.profileName}`}
            onClick={() => onEdit(rowData.profileId)}
          >
            Edit
          </Button>
        ),
      },
    ],
    [profileIds, onEdit],
  );

  if (isLoading || !registry || data === null) {
    return (
      <Flex flexDirection="column" padding={24} gap={16}>
        <Heading level={2}>Rules</Heading>
        {isError ? (
          <Notice tone="critical">{error ?? "Could not load settings."}</Notice>
        ) : (
          <Flex alignItems="center" gap={8}>
            <ProgressCircle />
            <Paragraph>Loading the rules of every profile...</Paragraph>
          </Flex>
        )}
      </Flex>
    );
  }

  const exceptions = kpis.exceptions;

  return (
    <Flex flexDirection="column" padding={24} gap={16}>
      <PageHeader
        title="Rules"
        subtitle="Every rule and exception across all profiles, to compare and search. To change one, edit it in its profile."
        chips={[
          {
            label: `${profiles.length} profile${profiles.length === 1 ? "" : "s"}, ${rows.length - exceptions} rule${rows.length - exceptions === 1 ? "" : "s"}, ${exceptions} exception${exceptions === 1 ? "" : "s"}`,
            tone: rows.length > 0 ? "success" : "warning",
          },
        ]}
      />

      {failed.length > 0 && (
        <Notice tone="critical">
          The rules of {failed.join(", ")} could not be read, so they are
          missing from this list.
        </Notice>
      )}

      <Flex gap={16} flexWrap="wrap">
        <KpiCard
          label="Rules"
          accent={Colors.Border.Primary.Default}
          value={kpis.rules}
          detail="one per event or detector"
        />
        <KpiCard
          label="Exceptions"
          accent={Colors.Border.Primary.Default}
          value={kpis.exceptions}
          detail="label conditions that override a rule"
        />
        <KpiCard
          label="Profiles with rules"
          value={kpis.profilesWithRules}
          detail={`of ${profiles.length}`}
          tone={kpis.profilesWithRules < profiles.length ? "warn" : "neutral"}
        />
        <KpiCard
          label="By value"
          accent={Colors.Border.Primary.Default}
          value={kpis.byValue}
          detail="severity read from the event text"
        />
        <KpiCard
          label="Switched off"
          value={kpis.off}
          detail="rules that are not applied"
          tone={kpis.off > 0 ? "warn" : "neutral"}
        />
      </Flex>

      <QuickTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "all", label: "All", count: tabCounts.all },
          { value: "rule", label: "Rules", count: tabCounts.rule },
          {
            value: "exception",
            label: "Exceptions",
            count: tabCounts.exception,
          },
          {
            value: "by-value",
            label: "By value",
            count: tabCounts["by-value"],
          },
          { value: "off", label: "Switched off", count: tabCounts.off },
        ]}
      />

      <FilterBar
        onFilterChange={(v) =>
          setFilters({
            query: readText(v, "query"),
            profiles: readStrings(v, "profiles"),
            kinds: readStrings(v, "kinds"),
            targets: readStrings(v, "targets"),
            severities: readStrings(v, "severities"),
            labelValues: readStrings(v, "labelValues"),
            states: readStrings(v, "states"),
          })
        }
      >
        {searchFilterItem("query", "Search", "Event, detector or label value")}
        {selectFilterItem(
          "profiles",
          "Profile",
          profiles.map((p) => ({ value: p.id, label: p.name })),
          true,
        )}
        {selectFilterItem("kinds", "Kind", [
          { value: "rule", label: "Rule" },
          { value: "exception", label: "Exception" },
        ])}
        {selectFilterItem("targets", "Applies to", [
          { value: "event", label: "Event name" },
          { value: "detector", label: "Anomaly detector" },
          { value: "any", label: "Any event" },
        ])}
        {selectFilterItem("severities", "Severity", [
          ...SEVERITY_LEVELS.map((s) => ({
            value: s,
            label: severityText(s),
          })),
          { value: BY_VALUE, label: "By value" },
        ])}
        {selectFilterItem(
          "labelValues",
          "Label value",
          labelOptions.map((o) => ({
            value: o.key,
            label: `${o.label} (${o.count})`,
          })),
          true,
        )}
        {selectFilterItem("states", "State", [
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ])}
        <FilterBar.ResetButton onClick={() => setFilters(NO_RULE_FILTERS)} />
      </FilterBar>

      {(hasRuleFilters(filters) || tab !== "all") && (
        <Text>
          Showing {shown.length} of {rows.length} rules.
        </Text>
      )}

      <AppTable data={shown} columns={columns} fullWidth>
        <AppTable.Pagination
          defaultPageSize={20}
          pageSizeOptions={[10, 20, 50, 100]}
        />
      </AppTable>
    </Flex>
  );
};
