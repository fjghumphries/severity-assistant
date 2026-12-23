import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Button } from "@dynatrace/strato-components/buttons";
import { Strong, Text } from "@dynatrace/strato-components/typography";
import { Chip } from "@dynatrace/strato-components/content";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { CheckmarkIcon } from "@dynatrace/strato-icons";

export type StepTone = "neutral" | "success" | "warning" | "critical";

export interface StepState {
  /** Short status, e.g. "3 rules" or "Route live". */
  label: string;
  tone: StepTone;
}

interface Props {
  n: number;
  title: string;
  /** What this step looks like now ("Live", "Changes pending"). */
  status?: StepState;
  /** Shown instead of the status chip when the step cannot be used yet. */
  blockedReason?: string;
  open?: boolean;
  onToggle?: () => void;
  /** Always shown: no chevron, nothing to click open (for a short, fixed sequence). */
  alwaysOpen?: boolean;
  /** With `total`, shows "Step n of total" and a Next button under the content (not on the last step). */
  total?: number;
  onNext?: () => void;
  children: React.ReactNode;
}

/**
 * One numbered step in a short sequence, the way the Settings app lays out its set-up flows: a
 * numbered square, the title, the step's status on the right, and its content indented below when
 * open. A finished step shows a tick instead of its number. Strato has no stepper component, so this
 * is built from Strato text, chips, icons and design tokens.
 */
export const StepRow = ({
  n,
  title,
  status,
  blockedReason,
  open = false,
  onToggle,
  alwaysOpen = false,
  total,
  onNext,
  children,
}: Props) => {
  const done = status?.tone === "success";
  const shown = alwaysOpen || open;
  return (
    <Flex flexDirection="column" gap={12}>
      <button
        type="button"
        onClick={alwaysOpen ? undefined : onToggle}
        aria-expanded={alwaysOpen ? undefined : open}
        style={{
          all: "unset",
          boxSizing: "border-box",
          width: "100%",
          cursor: alwaysOpen ? "default" : "pointer",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <span
          aria-hidden="true"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            flex: "none",
            width: 32,
            height: 32,
            borderRadius: 6,
            boxSizing: "border-box",
            border: `1px solid ${shown ? Colors.Border.Primary.Default : Colors.Border.Neutral.Default}`,
            background: Colors.Background.Surface.Default,
            color: done ? Colors.Text.Success.Default : undefined,
          }}
        >
          {done ? <CheckmarkIcon /> : <Strong>{n}</Strong>}
        </span>
        <Strong style={{ flex: 1 }}>{title}</Strong>
        {blockedReason ? (
          <Text>{blockedReason}</Text>
        ) : (
          status && (
            <Chip color={status.tone} size="condensed">
              {status.label}
            </Chip>
          )
        )}
        {!alwaysOpen && <span aria-hidden="true">{open ? "▾" : "▸"}</span>}
      </button>
      {shown && !blockedReason && (
        <div style={{ marginLeft: 44, paddingBottom: 8 }}>
          {children}
          {total !== undefined && (
            <Flex
              alignItems="center"
              justifyContent="space-between"
              gap={12}
              style={{ marginTop: 16 }}
            >
              <Text>{`Step ${n} of ${total}`}</Text>
              {onNext && n < total && (
                <Button variant="default" onClick={onNext}>
                  Next
                </Button>
              )}
            </Flex>
          )}
        </div>
      )}
    </Flex>
  );
};
