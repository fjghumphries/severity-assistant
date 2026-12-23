import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { Select } from "@dynatrace/strato-components/forms";
import {
  CategoricalBarChart,
  TimeseriesChart,
} from "@dynatrace/strato-components/charts";

import { SeverityFlowChart } from "../../components/SeverityFlow";
import type { Dimension, Series, SplitEntry } from "../../lib/monitor/derive";
import type { SeverityFlow } from "../../lib/monitor/flow";
import { ChartCard } from "./ChartCard";

const HALF: React.CSSProperties = { flex: 1, minWidth: 420 };

/** The two time series side by side: by severity, and by pipeline or by what the app did. */
export const TimeCharts = ({
  bySeverity,
  second,
  allPipelines,
}: {
  bySeverity: Series[];
  /** By pipeline when `allPipelines`, otherwise by what the app did. */
  second: Series[];
  allPipelines: boolean;
}) => (
  <Flex gap={16} flexWrap="wrap">
    <ChartCard heading="Events over time, by severity" style={HALF}>
      <TimeseriesChart data={bySeverity} variant="area" height={260} />
    </ChartCard>
    <ChartCard
      heading={
        allPipelines
          ? "Events over time, by pipeline"
          : "Events over time, by what the app did"
      }
      style={HALF}
    >
      <TimeseriesChart data={second} variant="area" height={260} />
    </ChartCard>
  </Flex>
);

export const SeverityFlowCard = ({ flow }: { flow: SeverityFlow }) => (
  <ChartCard heading="How severities change">
    <Text textStyle="small">
      Events the app processed: the severity they arrived with, what decided the
      new one, and what they ended with.
    </Text>
    <SeverityFlowChart flow={flow} />
  </ChartCard>
);

export type ColourBy = "outcome" | "pipeline";

/** Events split by one dimension as stacked bars, with the dimension (and, across pipelines, the
 * colouring) chosen in the header. */
export const SplitChartCard = ({
  split,
  dim,
  dims,
  dimLabel,
  onDimChange,
  allPipelines,
  colourBy,
  onColourByChange,
}: {
  split: SplitEntry[];
  dim: Dimension;
  dims: { value: Dimension; label: string }[];
  dimLabel: string;
  onDimChange: (dim: Dimension) => void;
  allPipelines: boolean;
  colourBy: ColourBy;
  onColourByChange: (by: ColourBy) => void;
}) => (
  <ChartCard
    heading={
      <Flex
        justifyContent="space-between"
        alignItems="center"
        flexWrap="wrap"
        gap={8}
      >
        <Heading level={4}>Events split by {dimLabel}</Heading>
        <Flex alignItems="center" gap={8}>
          {allPipelines && (
            <Select value={colourBy} onChange={(v) => v && onColourByChange(v)}>
              <Select.Content>
                <Select.Option value="outcome">
                  Colour by what the app did
                </Select.Option>
                <Select.Option value="pipeline">
                  Colour by pipeline
                </Select.Option>
              </Select.Content>
            </Select>
          )}
          <Select value={dim} onChange={(v) => v && onDimChange(v)}>
            <Select.Content>
              {dims.map((d) => (
                <Select.Option key={d.value} value={d.value}>
                  {d.label}
                </Select.Option>
              ))}
            </Select.Content>
          </Select>
        </Flex>
      </Flex>
    }
  >
    <CategoricalBarChart
      data={split.map((s) => ({
        category: s.category,
        value: s.segments,
      }))}
      // Strato's new XY-based bar renderer (feature flag "categoricalBarToXY") throws
      // "scale.bandwidth is not a function" on stacked bars; the legacy renderer is fine.
      __useXYAdoption={false}
      groupMode="stacked"
      height={320}
    />
  </ChartCard>
);
