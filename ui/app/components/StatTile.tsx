import React from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";
import { StatButton } from "./StatButton";
import { TONE_COLOR, type StatTone } from "./statTone";

interface Props {
  label: string;
  value: number | string;
  tone?: StatTone;
  /** Opens the drilldown. The tile is inert (no pointer, no click) when `value` is 0. */
  onClick?: () => void;
}

/**
 * A compact stat: the number and its label on one line, about a third the height of the chart
 * widget it replaces. A strip of these informs without becoming the loudest thing on the screen.
 */
export const StatTile = ({
  label,
  value,
  tone = "neutral",
  onClick,
}: Props) => {
  return (
    <StatButton label={label} value={value} onClick={onClick}>
      {(active) => (
        <Surface padding={12} elevation={active ? "raised" : "flat"}>
          <Flex alignItems="baseline" gap={12} justifyContent="space-between">
            <Text>{label}</Text>
            <Heading level={4} style={{ color: TONE_COLOR[tone] }}>
              {value}
            </Heading>
          </Flex>
        </Surface>
      )}
    </StatButton>
  );
};
