import React from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Text } from "@dynatrace/strato-components/typography";

import { StatButton } from "./StatButton";
import { TONE_COLOR, type StatTone } from "./statTone";

interface Props {
  /** Small caps heading: what is being counted. */
  label: string;
  value: number | string;
  /** One line of context under the number, e.g. "of 12 profiles". */
  detail?: string;
  /** Colours the number only when it calls for attention (a zero is never "bad"). */
  tone?: StatTone;
  /** Opens the drilldown. The card is inert when `value` is 0. */
  onClick?: () => void;
  /** Extra content under the detail, such as a small bar. */
  children?: React.ReactNode;
  /** A coloured left edge for a card that is not about attention, so a row of cards reads as one family. */
  accent?: string;
}

/**
 * A headline figure: a small label, the number large, one line of context. A row of these gives
 * the answer before anything is read; `StatTile` is the compact one-line variant for inside pages.
 */
export const KpiCard = ({
  label,
  value,
  detail,
  tone = "neutral",
  onClick,
  children,
  accent,
}: Props) => {
  return (
    <StatButton
      label={label}
      value={value}
      onClick={onClick}
      style={{ display: "block", boxSizing: "border-box", minWidth: 0 }}
    >
      {(active) => (
        <Surface
          padding={12}
          elevation={active ? "raised" : "flat"}
          style={{
            height: "100%",
            boxSizing: "border-box",
            // A coloured edge only for a figure that calls for attention, so a quiet card stays quiet.
            borderLeft:
              (TONE_COLOR[tone] ?? accent)
                ? `4px solid ${TONE_COLOR[tone] ?? accent}`
                : undefined,
          }}
        >
          <Flex flexDirection="column" gap={4}>
            <Text
              textStyle="small"
              style={{
                textTransform: "uppercase",
                letterSpacing: 1,
                fontWeight: 600,
              }}
            >
              {label}
            </Text>
            <Heading level={3} style={{ color: TONE_COLOR[tone] }}>
              {value}
            </Heading>
            {detail && <Text textStyle="small">{detail}</Text>}
            {children}
          </Flex>
        </Surface>
      )}
    </StatButton>
  );
};
