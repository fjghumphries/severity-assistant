import React from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";

/** A plain, always-open block of the editor: a heading and its fields, no expanding. */
export const EditorSection = ({
  title,
  accent,
  children,
}: {
  title: string;
  accent?: boolean;
  children: React.ReactNode;
}) => (
  <div
    style={{
      border: `1px solid ${accent ? Colors.Border.Primary.Default : Colors.Border.Neutral.Default}`,
      borderLeft: `4px solid ${accent ? Colors.Border.Primary.Default : Colors.Border.Neutral.Default}`,
      borderRadius: 8,
      padding: 16,
    }}
  >
    <Flex flexDirection="column" gap={12}>
      <Heading level={5}>{title}</Heading>
      {children}
    </Flex>
  </div>
);
