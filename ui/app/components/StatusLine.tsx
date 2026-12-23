import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph, Text } from "@dynatrace/strato-components/typography";
import { CriticalIcon } from "@dynatrace/strato-icons";

export interface StatusMessage {
  ok: boolean;
  text: string;
}

interface Props {
  message: StatusMessage;
  /** Render the text as small `Text` instead of a `Paragraph`. */
  small?: boolean;
  /** Extra content after the text (for example a button). */
  children?: React.ReactNode;
}

/** The result line under an action: a critical icon on failure, then the message. */
export const StatusLine = ({ message, small, children }: Props) => (
  <Flex alignItems="center" gap={8}>
    {!message.ok && <CriticalIcon />}
    {small ? (
      <Text>{message.text}</Text>
    ) : (
      <Paragraph>{message.text}</Paragraph>
    )}
    {children}
  </Flex>
);
