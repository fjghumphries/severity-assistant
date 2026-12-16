import React from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { ProgressBar } from "@dynatrace/strato-components/content";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";

import {
  type Budget,
  type BudgetLevel,
  lookupBudget,
  processorBudget,
} from "../../lib/compiler/budget";
import type { CompileStats } from "../../lib/compiler/types";

const COLOR: Record<BudgetLevel, "primary" | "warning" | "critical"> = {
  ok: "primary",
  warn: "warning",
  full: "critical",
};

const kb = (bytes: number) =>
  `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} KB`;

const Meter = ({
  label,
  budget,
  value,
  detail,
}: {
  label: string;
  budget: Budget;
  value: string;
  detail: string;
}) => (
  <Flex flexDirection="column" gap={4}>
    <Flex justifyContent="space-between" alignItems="baseline" gap={12}>
      <Text>
        <Strong>{label}</Strong>
      </Text>
      <Text>{value}</Text>
    </Flex>
    <ProgressBar
      value={Math.min(budget.used, budget.limit)}
      min={0}
      max={budget.limit}
      color={COLOR[budget.level]}
      aria-label={`${label}: ${value}`}
      aria-valuetext={value}
    />
    <Text>{detail}</Text>
  </Flex>
);

interface Props {
  stats: CompileStats;
}

/**
 * How full a profile's two platform budgets are, so the limit is seen before the publish
 * warning (80 KB / 800 processors) or the refusal (100 KB / 1,000). Advice appears from 60% of the
 * lookup budget and names the longest keys, since key length is what an entry costs.
 */
export const BudgetMeter = ({ stats }: Props) => {
  const lookup = lookupBudget(stats);
  const procs = processorBudget(stats);
  if (lookup.entries === 0 && stats.exceptionProcessorCount === 0) return null;

  return (
    <Surface padding={16}>
      <Flex flexDirection="column" gap={16}>
        <Heading level={5}>Room in this profile</Heading>
        <Flex gap={24} flexWrap="wrap">
          <div style={{ flex: "1 1 320px" }}>
            <Meter
              label="Fixed-severity rules"
              budget={lookup}
              value={`${kb(lookup.used)} of ${kb(lookup.limit)}`}
              detail={
                lookup.averageBytes === null
                  ? "No fixed-severity rules yet."
                  : `${lookup.entries} rule${lookup.entries === 1 ? "" : "s"}, about ${Math.round(lookup.averageBytes)} bytes each. Room for about ${lookup.roomForMore} more of that size.`
              }
            />
          </div>
          <div style={{ flex: "1 1 320px" }}>
            <Meter
              label="Processors"
              budget={procs}
              value={`${procs.used} of ${procs.limit}`}
              detail={`${stats.exceptionProcessorCount} for exceptions; thresholds and name patterns count here too.`}
            />
          </div>
        </Flex>
        {lookup.showAdvice && lookup.costliest.length > 0 && (
          <Text>
            A rule costs its event name or detector id plus about 3 bytes, so
            long names use the room fastest. Longest now:{" "}
            {lookup.costliest
              .map(
                (k) =>
                  `${k.key.length > 60 ? `${k.key.slice(0, 57)}...` : k.key} (${k.chars})`,
              )
              .join("; ")}
            . To fit more, cover a family of names that start the same way with
            one Starts with rule, or target the detector instead of each of its
            event names.
          </Text>
        )}
      </Flex>
    </Surface>
  );
};
