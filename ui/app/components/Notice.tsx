import React from "react";

import { MessageContainer } from "@dynatrace/strato-components/content";
import {
  CriticalIcon,
  InformationIcon,
  SuccessIcon,
  WarningIcon,
} from "@dynatrace/strato-icons";

const ICON = {
  neutral: InformationIcon,
  primary: InformationIcon,
  success: SuccessIcon,
  warning: WarningIcon,
  critical: CriticalIcon,
};

/**
 * An in-page message in Strato's `MessageContainer`: a warning, an error, a success or a plain
 * note, with an optional title and action. One wrapper so every notice in the app looks and reads
 * the same, instead of an icon and a line of text assembled by hand at each site.
 */
export const Notice = ({
  tone = "warning",
  title,
  action,
  children,
}: {
  tone?: "neutral" | "primary" | "success" | "warning" | "critical";
  title?: React.ReactNode;
  /** Buttons for the one or two things to do about it. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <MessageContainer variant={tone} style={{ width: "100%" }}>
    <MessageContainer.Prefix>
      {React.createElement(ICON[tone])}
    </MessageContainer.Prefix>
    {title && <MessageContainer.Title>{title}</MessageContainer.Title>}
    <MessageContainer.Description>{children}</MessageContainer.Description>
    {action && <MessageContainer.Actions>{action}</MessageContainer.Actions>}
  </MessageContainer>
);
