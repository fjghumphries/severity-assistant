import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { ProgressBar } from "@dynatrace/strato-components/content";
import { Text } from "@dynatrace/strato-components/typography";

import type { ProfileBudget } from "../lib/fleet/budget";

const COLOR = {
  ok: "primary",
  warn: "warning",
  full: "critical",
} as const;

/** One profile's fuller platform budget in a table cell: a bar plus which budget it is. */
export const BudgetCell = ({ budget }: { budget: ProfileBudget | null }) => {
  if (budget === null) return <Text>...</Text>;
  if (budget.kind === "empty") return <Text>No rules yet</Text>;
  if (budget.kind === "invalid") return <Text>Does not compile</Text>;
  const what = budget.binding === "lookup" ? "of rule data" : "of processors";
  return (
    <Flex flexDirection="column" gap={2} style={{ minWidth: 140 }}>
      <ProgressBar
        value={Math.min(budget.percent, 100)}
        min={0}
        max={100}
        color={COLOR[budget.level]}
        aria-label={`${budget.percent}% ${what}`}
        aria-valuetext={`${budget.percent}% ${what}`}
      />
      <Text>
        {budget.percent}% {what}
      </Text>
    </Flex>
  );
};
