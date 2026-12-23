import React from "react";
import { useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import { HelpTip } from "./HelpTip";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";

import { PROSE_WIDTH } from "./Prose";
import type { StepState } from "./StepRow";

export interface PageAction {
  label: string;
  to?: string;
  onClick?: () => void;
  disabled?: boolean;
}

interface Props {
  title: string;
  /** What this screen is for: shown behind an info icon next to the title, so it stays out of the way. */
  subtitle?: React.ReactNode;
  /** Status beside the title, for this page's own state (e.g. "Up to date"). */
  chips?: StepState[];
  /** An action for this screen (not navigation: the tabs do that). */
  action?: PageAction;
  /** Shown under the subtitle when something needs attention first. */
  note?: React.ReactNode;
  /** A small "back" control in the title row (e.g. from one profile to All profiles). */
  back?: PageAction;
}

/** A page's title, what it is for, its status, and the one next action. The step navigation lives
 * in the side rail, so this no longer repeats it. */
export const PageHeader = ({
  title,
  subtitle,
  chips,
  action,
  note,
  back,
}: Props) => {
  const navigate = useNavigate();
  return (
    <Flex flexDirection="column" gap={4}>
      <Flex
        justifyContent="space-between"
        alignItems="center"
        gap={16}
        flexWrap="wrap"
      >
        <Flex alignItems="center" gap={12} flexWrap="wrap">
          {back && (
            <Button
              variant="default"
              onClick={() => back.onClick?.()}
              aria-label={back.label}
            >
              &larr; {back.label}
            </Button>
          )}
          <Heading level={3}>{title}</Heading>
          {chips?.map((c, i) => (
            <Chip key={i} color={c.tone} size="condensed">
              {c.label}
            </Chip>
          ))}
          {subtitle && <HelpTip label="About">{subtitle}</HelpTip>}
        </Flex>
        {action && (
          <Button
            variant="default"
            disabled={action.disabled}
            onClick={() =>
              action.onClick
                ? action.onClick()
                : action.to && navigate(action.to)
            }
          >
            {action.label}
          </Button>
        )}
      </Flex>
      {note && (
        <Text style={{ maxWidth: PROSE_WIDTH }}>
          <Strong>{note}</Strong>
        </Text>
      )}
    </Flex>
  );
};
