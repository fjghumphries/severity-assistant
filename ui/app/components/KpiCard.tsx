import React from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";

import type { StatTone } from "./StatTile";

const TONE_COLOR: Record<StatTone, string | undefined> = {
  neutral: undefined,
  good: Colors.Text.Success.Default,
  warn: Colors.Text.Warning.Default,
  bad: Colors.Text.Critical.Default,
};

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
}: Props) => {
  const active = onClick !== undefined && Number(value) > 0;
  return (
    <button
      type="button"
      onClick={active ? onClick : undefined}
      aria-label={
        active ? `${label}: ${value}. Show details` : `${label}: ${value}`
      }
      style={{
        all: "unset",
        display: "block",
        boxSizing: "border-box",
        flex: "1 1 180px",
        minWidth: 0,
        cursor: active ? "pointer" : "default",
      }}
    >
      <Surface
        padding={16}
        elevation={active ? "raised" : "flat"}
        style={{ height: "100%" }}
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
          <Text
            textStyle="base-emphasized"
            style={{
              fontSize: 32,
              lineHeight: "40px",
              color: TONE_COLOR[tone],
            }}
          >
            {value}
          </Text>
          {detail && <Text textStyle="small">{detail}</Text>}
        </Flex>
      </Surface>
    </button>
  );
};
