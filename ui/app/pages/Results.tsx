import React, { useEffect, useMemo, useState } from "react";

import { useDql } from "@dynatrace-sdk/react-hooks";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Select, ToggleButtonGroup } from "@dynatrace/strato-components/forms";
import { ProgressCircle } from "@dynatrace/strato-components/content";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { severityText } from "../components/SeverityBadge";
import { KpiCard } from "../components/KpiCard";
import {
  useAllProfilesScope,
  useEffectiveRegistry,
  useSharedRegistry,
} from "../lib/config/ProfileContext";
import { useRegistry } from "../lib/config/useRegistry";
import { useRules } from "../lib/config/useRules";
import { ExplainPanel } from "./rules/ExplainPanel";
import { deriveEventCatalogue } from "../lib/queries/derive";
import { useAnomalyDetectors } from "../lib/queries/useAnomalyDetectors";
import {
  byDetector,
  classify,
  dimensionsWithLabels,
  Dimension,
  FILTER_DIMENSIONS,
  filterOptions,
  filterRows,
  Filters,
  normalizeRows,
  OUTCOME_LABEL,
  splitBy,
  timeSeriesBy,
  toDiscoveryRows,
  totals,
  onlyPipeline,
  withPipelineLabels,
} from "../lib/monitor/derive";
import {
  BUCKET,
  buildMonitorQuery,
  MONITOR_ROW_LIMIT,
  MonitorRow,
  slotFields,
  slotLabels,
} from "../lib/monitor/query";
import { severityFlow } from "../lib/monitor/flow";
import { useDetectorLabels } from "../lib/queries/useDetectorLabels";
import { PageHeader } from "../components/PageHeader";
import { Notice } from "../components/Notice";
import { simulate } from "../lib/simulate/simulate";
import { DISCOVERY_WINDOWS, DiscoveryWindow } from "../lib/types/discovery";
import { AppTable } from "../components/AppTable";
import { detectorColumns } from "./results/columns";
import {
  SeverityFlowCard,
  SplitChartCard,
  TimeCharts,
  type ColourBy,
} from "./results/ResultsCharts";
import { DrilldownSheet, type DrilldownKind } from "./results/DrilldownSheet";
import { ResultsFilters, type FilterOption } from "./results/ResultsFilters";

const SEVERITY_SERIES = (r: MonitorRow) =>
  severityText(r["event.severity"] ?? null);
const OUTCOME_SERIES = (r: MonitorRow) => OUTCOME_LABEL[classify(r)];
const PIPELINE_SERIES = (r: MonitorRow) =>
  r.pipelineLabel ?? "(no pipeline recorded)";

/**
 * Events: monitoring of the events themselves -- how many, when, for which detector and
 * business fields, and what the app's pipeline did to them. The Pipeline tab is configuration;
 * this is where its effect is observed. One query, everything else is derived client-side.
 */
export const Results = () => {
  const [window, setWindow] = useState<DiscoveryWindow>("24h");
  const [dim, setDim] = useState<Dimension>("bu");
  const [open, setOpen] = useState<DrilldownKind | null>(null);
  const [filters, setFilters] = useState<Filters>({});
  // "profile": only events this profile's pipeline processed. "all": every event, so the
  // pipelines can be told apart.
  const { allProfiles } = useAllProfilesScope();
  const [scope, setScope] = useState<"profile" | "all">(
    allProfiles ? "all" : "profile",
  );
  // The scope follows the profile list on the left: picking All profiles there means every
  // pipeline here, picking a profile means that profile's. The toggle below can still be changed
  // by hand until the selection on the left changes again.
  useEffect(() => {
    setScope(allProfiles ? "all" : "profile");
  }, [allProfiles]);
  const [colourBy, setColourBy] = useState<ColourBy>("outcome");

  const { registry, isLoading: registryLoading } = useRegistry();
  const dims = useMemo(
    () => dimensionsWithLabels(slotLabels(registry)),
    [registry],
  );
  const query = buildMonitorQuery(window, slotFields(registry));
  const {
    data,
    error,
    isLoading: queryLoading,
    isError,
    refetch,
  } = useDql<MonitorRow>(query, { enabled: !registryLoading });
  const loading = queryLoading || registryLoading;
  const { registry: sharedRegistry } = useSharedRegistry();
  const { registry: profileRegistry } = useEffectiveRegistry();
  const pipelineNames = useMemo(() => {
    const names = new Map<string, string>();
    if (sharedRegistry) {
      names.set(sharedRegistry.pipelineCustomId, "Default");
      for (const p of sharedRegistry.profiles ?? [])
        names.set(p.pipelineCustomId, p.name);
    }
    return names;
  }, [sharedRegistry]);
  const everyRow = useMemo(
    () => withPipelineLabels(normalizeRows(data?.records ?? []), pipelineNames),
    [data, pipelineNames],
  );
  const profilePipeline = profileRegistry?.pipelineCustomId ?? "";
  const allRows = useMemo(
    () =>
      scope === "profile" ? onlyPipeline(everyRow, profilePipeline) : everyRow,
    [everyRow, scope, profilePipeline],
  );
  const scannedGb = data?.metadata?.grail?.scannedBytes
    ? (data.metadata.grail.scannedBytes / 1e9).toFixed(1)
    : undefined;

  const detectorIds = useMemo(
    () => [
      ...new Set(allRows.flatMap((r) => (r.detector ? [r.detector] : []))),
    ],
    [allRows],
  );
  const detectorName = useDetectorLabels(detectorIds);
  const { rules } = useRules();

  const rows = useMemo(
    () => filterRows(allRows, filters, detectorName),
    [allRows, filters, detectorName],
  );
  const filterOpts = useMemo<FilterOption[]>(
    () =>
      FILTER_DIMENSIONS.map((d) => ({
        dim: d,
        label: dims.find((x) => x.value === d)?.label ?? d,
        options: filterOptions(allRows, d, detectorName),
      })),
    [allRows, detectorName, dims],
  );
  const filtersActive = Object.values(filters).some((v) => v.length > 0);

  const t = useMemo(() => totals(rows), [rows]);
  const bucketMs = BUCKET[window].ms;
  const bySeverity = useMemo(
    () => timeSeriesBy(rows, bucketMs, SEVERITY_SERIES),
    [rows, bucketMs],
  );
  // Only the second series that is shown on screen is computed.
  const bySecond = useMemo(
    () =>
      timeSeriesBy(
        rows,
        bucketMs,
        scope === "all" ? PIPELINE_SERIES : OUTCOME_SERIES,
      ),
    [rows, bucketMs, scope],
  );
  // Colouring by pipeline only means something when more than one is on screen.
  const colouring = scope === "all" ? colourBy : "outcome";
  const split = useMemo(
    () =>
      splitBy(
        rows,
        dim,
        detectorName,
        12,
        colouring === "pipeline" ? PIPELINE_SERIES : undefined,
      ),
    [rows, dim, detectorName, colouring],
  );
  const flow = useMemo(() => severityFlow(rows, severityText), [rows]);
  const detectorRows = useMemo(
    () => byDetector(rows, detectorName),
    [rows, detectorName],
  );
  // Explain works on every event in the window, not on the filtered view above.
  const explainRows = useMemo(() => toDiscoveryRows(everyRow), [everyRow]);
  const explainCatalogue = useMemo(
    () => deriveEventCatalogue(explainRows),
    [explainRows],
  );
  const { detectors: explainDetectors } = useAnomalyDetectors();
  const sim = useMemo(() => {
    if (!registry || rows.length === 0) return null;
    // With no filter and every pipeline on show, `rows` is the very list Explain already collapsed.
    const input = rows === everyRow ? explainRows : toDiscoveryRows(rows);
    return simulate(input, rules, registry);
  }, [rows, everyRow, explainRows, rules, registry]);

  const dimLabel = dims.find((d) => d.value === dim)?.label ?? "";
  const truncated = allRows.length >= MONITOR_ROW_LIMIT;

  return (
    <Flex flexDirection="column" padding={24} gap={16}>
      <Flex flexDirection="column" gap={8}>
        <PageHeader
          title="Validate"
          subtitle={
            <>
              What happened to recent events, and what the severity pipeline did
              to them.
              {scannedGb &&
                ` This view scanned ${scannedGb} GB; a wider window scans proportionally more.`}
            </>
          }
          chips={[
            {
              label:
                t.processed > 0
                  ? `${t.modified} modified`
                  : "nothing processed yet",
              tone: t.processed > 0 ? "success" : "neutral",
            },
          ]}
        />
        <Flex justifyContent="flex-end">
          <Flex alignItems="center" gap={8}>
            <ToggleButtonGroup
              value={scope}
              onChange={(v) => v && setScope(v as typeof scope)}
            >
              <ToggleButtonGroup.Item value="profile">
                This profile
              </ToggleButtonGroup.Item>
              <ToggleButtonGroup.Item value="all">
                All pipelines
              </ToggleButtonGroup.Item>
            </ToggleButtonGroup>
            <Select value={window} onChange={(v) => v && setWindow(v)}>
              <Select.Content>
                {DISCOVERY_WINDOWS.map((w) => (
                  <Select.Option key={w.value} value={w.value}>
                    {w.label}
                  </Select.Option>
                ))}
              </Select.Content>
            </Select>
            <Button
              variant="emphasized"
              disabled={loading}
              onClick={() => void refetch()}
            >
              Refresh
            </Button>
          </Flex>
        </Flex>
      </Flex>

      {isError && (
        <Flex alignItems="center" gap={8}>
          <CriticalIcon />
          <Text>{error?.message ?? "Query failed."}</Text>
          <Button variant="emphasized" onClick={() => void refetch()}>
            Retry
          </Button>
        </Flex>
      )}

      {loading && (
        <Flex alignItems="center" gap={8}>
          <ProgressCircle />
          <Text>Loading events...</Text>
        </Flex>
      )}

      {!loading && !isError && (
        <>
          {scope === "profile" &&
            allRows.length === 0 &&
            everyRow.length > 0 && (
              <Notice
                tone="neutral"
                title={
                  <>
                    No event in this window went through this profile&apos;s
                    pipeline.
                  </>
                }
              >
                {" "}
                The tenant had{" "}
                {everyRow.reduce((n, r) => n + r.c, 0).toLocaleString()} events
                in this window, none of them through this profile. Its route may
                be off, or its matcher may not match these events (a new
                profile&apos;s matcher starts narrow). Switch to{" "}
                <Strong>All pipelines</Strong> to see where they went.
              </Notice>
            )}
          {t.processed === 0 &&
            !(
              scope === "profile" &&
              allRows.length === 0 &&
              everyRow.length > 0
            ) && (
              <Notice
                tone="neutral"
                title={
                  <>
                    No event in this window has passed through the app&apos;s
                    pipeline yet.
                  </>
                }
              >
                {" "}
                Processed and Modified stay at 0 until the route is live. Until
                then use &quot;Would change&quot; to preview the effect of your
                rules on these events.
              </Notice>
            )}
          {truncated && (
            <Text>
              The result hit the {MONITOR_ROW_LIMIT.toLocaleString()}-row limit,
              so counts are partial. Use a narrower window.
            </Text>
          )}

          <ResultsFilters
            options={filterOpts}
            filters={filters}
            onChange={(dim, values) =>
              setFilters((prev) => ({ ...prev, [dim]: values }))
            }
            onClear={() => setFilters({})}
            active={filtersActive}
          />

          <Flex gap={16} flexWrap="wrap">
            <KpiCard
              label="Events"
              value={t.total.toLocaleString()}
              detail={`in the last ${window}`}
              onClick={t.total > 0 ? () => setOpen("total") : undefined}
            />
            <KpiCard
              label="Processed by the app"
              value={t.processed.toLocaleString()}
              detail={
                t.total > 0
                  ? `${Math.round((100 * t.processed) / t.total)}% of events`
                  : "nothing yet"
              }
              onClick={t.processed > 0 ? () => setOpen("processed") : undefined}
            />
            <KpiCard
              label="Modified"
              value={t.modified.toLocaleString()}
              detail="severity changed by the app"
              tone={t.modified > 0 ? "warn" : "neutral"}
              onClick={t.modified > 0 ? () => setOpen("modified") : undefined}
            />
            <KpiCard
              label="No rule matched"
              value={t.unmatched.toLocaleString()}
              detail="events left to the fallback"
              tone={t.unmatched > 0 ? "bad" : "neutral"}
              onClick={t.unmatched > 0 ? () => setOpen("unmatched") : undefined}
            />
            {sim && (
              <KpiCard
                label="Would change"
                value={sim.changedEvents.toLocaleString()}
                detail="simulated with the current rules"
                onClick={
                  sim.changedEvents > 0 ? () => setOpen("simulated") : undefined
                }
              />
            )}
          </Flex>

          <TimeCharts
            bySeverity={bySeverity}
            second={bySecond}
            allPipelines={scope === "all"}
          />

          <SeverityFlowCard flow={flow} />

          <SplitChartCard
            split={split}
            dim={dim}
            dims={dims}
            dimLabel={dimLabel}
            onDimChange={setDim}
            allPipelines={scope === "all"}
            colourBy={colourBy}
            onColourByChange={setColourBy}
          />

          <Flex flexDirection="column" gap={8}>
            <Heading level={4}>By anomaly detector</Heading>
            <AppTable
              data={detectorRows}
              columns={detectorColumns}
              sortable
              fullWidth
            />
          </Flex>
        </>
      )}

      {/* The events behind these numbers, each with the severity the profile's rules would give it. */}
      {!loading &&
        !isError &&
        registry &&
        (allProfiles ? (
          <Text>
            Choose a profile on the left to explain these events with its rules.
          </Text>
        ) : (
          <ExplainPanel
            rules={rules}
            registry={registry}
            eventCatalogue={explainCatalogue}
            discoveryRows={explainRows}
            detectors={explainDetectors}
          />
        ))}

      <DrilldownSheet
        open={open}
        onClose={() => setOpen(null)}
        rows={rows}
        sim={sim}
      />
    </Flex>
  );
};
