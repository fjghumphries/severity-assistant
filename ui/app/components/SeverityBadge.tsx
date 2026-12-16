import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";

import { allBoundsSet, parseBounds } from "../lib/rules/bounds";

/** 1 is the most severe. */
const SEVERITY: Record<string, { label: string }> = {
  "1": { label: "1 Critical" },
  "2": { label: "2 Major" },
  "3": { label: "3 Minor" },
  "4": { label: "4 Warning" },
  "5": { label: "5 Information" },
};

/** One hue per level, running from hot to cool: red for Critical, orange for Major, yellow for
 * Minor, blue for Warning and grey for Information. Only Critical is red, so a list is not a wall
 * of red. Colour never stands alone: the name and number always come with it. */
export const SEVERITY_COLOR: Record<string, string> = {
  "1": Colors.Text.Critical.Default,
  "2": "#e8730c",
  "3": "#f2b705",
  "4": Colors.Text.Primary.Default,
  "5": Colors.Text.Neutral.Subdued,
};

export const SeverityMark = ({
  severity,
  color,
}: {
  severity: string;
  color?: string;
}) => (
  <span
    aria-hidden="true"
    style={{
      display: "inline-block",
      flex: "none",
      width: 10,
      height: 10,
      transform: "rotate(45deg)",
      background:
        color ?? SEVERITY_COLOR[severity] ?? Colors.Text.Neutral.Default,
    }}
  />
);

/** A severity as a pill: bold text on a background tinted with the level's own colour; every level uses the same recipe. */
const SeverityPill = ({
  severity,
  children,
}: {
  severity: string;
  children: React.ReactNode;
}) => {
  const color = SEVERITY_COLOR[severity] ?? Colors.Text.Neutral.Default;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "2px 8px",
        borderRadius: 4,
        fontWeight: 600,
        whiteSpace: "nowrap",
        color: Colors.Text.Neutral.Default,
        background: `color-mix(in srgb, ${color} 16%, transparent)`,
        border: `1px solid color-mix(in srgb, ${color} 45%, transparent)`,
      }}
    >
      <SeverityMark severity={severity} />
      {children}
    </span>
  );
};

/** The level names alone, without the number. */
export const SEVERITY_NAME: Record<string, string> = {
  "1": "Critical",
  "2": "Major",
  "3": "Minor",
  "4": "Warning",
  "5": "Information",
};

export const severityText = (severity: string | null | undefined): string =>
  severity ? (SEVERITY[severity]?.label ?? `Severity ${severity}`) : "Not set";

/**
 * One severity, as a pill. `null`/absent renders as a quiet "Not set" rather than a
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
    <SeverityPill severity={severity}>{known?.label ?? severity}</SeverityPill>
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
    <SeverityPill severity={severity}>{children}</SeverityPill>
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
