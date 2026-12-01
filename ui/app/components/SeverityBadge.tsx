import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import Colors from "@dynatrace/strato-design-tokens/colors";

import { allBoundsSet, parseBounds } from "../lib/rules/bounds";

type Tone = "neutral" | "primary" | "success" | "warning" | "critical";

/** 1 is the most severe. The colour carries the meaning, so a table of severities is scannable
 * without reading every cell. */
const SEVERITY: Record<string, { label: string; tone: Tone }> = {
  "1": { label: "1 Critical", tone: "critical" },
  "2": { label: "2 Major", tone: "critical" },
  "3": { label: "3 Minor", tone: "warning" },
  "4": { label: "4 Warning", tone: "primary" },
  "5": { label: "5 Informational", tone: "neutral" },
};

/** The filled diamond the Problems app shows beside a severity, one colour per level (dark red for
 * Critical, lighter reds below it, then amber and blue). Colour never stands alone: the name and
 * number always come with it. */
const SEVERITY_COLOR: Record<string, string> = {
  "1": `color-mix(in srgb, ${Colors.Text.Critical.Default} 60%, black)`,
  "2": Colors.Text.Critical.Default,
  "3": `color-mix(in srgb, ${Colors.Text.Critical.Default} 70%, white)`,
  "4": Colors.Text.Warning.Default,
  "5": Colors.Text.Primary.Default,
};

export const SeverityMark = ({ severity }: { severity: string }) => (
  <span
    aria-hidden="true"
    style={{
      display: "inline-block",
      flex: "none",
      width: 9,
      height: 9,
      transform: "rotate(45deg)",
      background: SEVERITY_COLOR[severity] ?? Colors.Text.Neutral.Default,
    }}
  />
);

/** The level names alone, without the number. */
const SEVERITY_NAME: Record<string, string> = {
  "1": "Critical",
  "2": "Major",
  "3": "Minor",
  "4": "Warning",
  "5": "Informational",
};

export const severityText = (severity: string | null | undefined): string =>
  severity ? (SEVERITY[severity]?.label ?? `Severity ${severity}`) : "Not set";

/**
 * One severity, as a coloured chip. `null`/absent renders as a quiet "Not set" rather than a
 * dash, so an event that carries no severity is not mistaken for a misconfigured rule.
 */
export const SeverityBadge = ({
  severity,
}: {
  severity: string | null | undefined;
}) => {
  if (!severity) return <Text>Not set</Text>;
  const known = SEVERITY[severity];
  return (
    <Chip color={known?.tone ?? "neutral"} size="condensed">
      <Flex alignItems="center" gap={6}>
        <SeverityMark severity={severity} />
        {known?.label ?? severity}
      </Flex>
    </Chip>
  );
};

/** A severity's coloured chip with its diamond and any text, e.g. "Critical >= 70". The same colour
 * as the plain `SeverityBadge`, so fixed and by-value rules read alike. */
export const SeverityValueChip = ({
  severity,
  children,
  title,
}: {
  severity: string;
  children: React.ReactNode;
  title?: string;
}) => (
  <span title={title}>
    <Chip color={SEVERITY[severity]?.tone ?? "neutral"} size="condensed">
      <Flex alignItems="center" gap={6}>
        <SeverityMark severity={severity} />
        {children}
      </Flex>
    </Chip>
  </span>
);

/** Before -> after, for a diff or a simulated change. */
export const SeverityChange = ({
  from,
  to,
}: {
  from: string | null | undefined;
  to: string | null | undefined;
}) => (
  <Flex alignItems="center" gap={4}>
    <SeverityBadge severity={from} />
    <Text>&rarr;</Text>
    <SeverityBadge severity={to} />
  </Flex>
);

/**
 * How a rule decides severity: a fixed value, or a range read from the event text. A threshold
 * rule always stores `severity: null`, so showing the bare value would render every one of them
 * as unconfigured.
 */
export const RuleSeverity = ({
  ruleType,
  severity,
  thresholdBounds,
}: {
  ruleType: string;
  severity: string | null;
  thresholdBounds: string | null;
}) => {
  if (ruleType === "threshold") {
    const bounds = parseBounds(thresholdBounds);
    const used = bounds.flatMap((b, i) => (b === null ? [] : [{ b, i }]));
    if (used.length === 0) return <Text>Not configured</Text>;
    // One diamond and value per severity that is set, highest first: at a glance "70 and up is
    // Critical, 50 and up is Major". Hovering a value names the severity.
    return (
      <Flex alignItems="center" gap={6} flexWrap="wrap">
        {used.map(({ b, i }) => (
          <SeverityValueChip
            key={i}
            severity={String(i + 1)}
            title={`${severityText(String(i + 1))}: ${b} and above`}
          >
            {SEVERITY_NAME[String(i + 1)]} &ge; {b}
          </SeverityValueChip>
        ))}
        {allBoundsSet(bounds) && (
          <SeverityValueChip severity="5" title="Below the lowest value">
            {SEVERITY_NAME["5"]} below
          </SeverityValueChip>
        )}
      </Flex>
    );
  }
  return <SeverityBadge severity={severity} />;
};
