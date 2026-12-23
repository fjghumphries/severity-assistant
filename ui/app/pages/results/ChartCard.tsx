import React from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";

/** A padded surface with a level-4 heading over its content: the frame every Validate chart shares.
 * A string `heading` becomes the heading; a node is used as the whole header (for a title with
 * controls beside it). */
export const ChartCard = ({
  heading,
  style,
  children,
}: {
  heading: React.ReactNode;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) => (
  <Surface padding={24} style={style}>
    <Flex flexDirection="column" gap={8}>
      {typeof heading === "string" ? (
        <Heading level={4}>{heading}</Heading>
      ) : (
        heading
      )}
      {children}
    </Flex>
  </Surface>
);
