import React from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";

import { Prose } from "../../components/Prose";
import { LIMITS } from "./content";

export const Limits = () => (
  <Flex flexDirection="column" gap={16}>
    <Heading level={4}>Reference: limits</Heading>

    <Flex flexDirection="column" gap={16}>
      <Prose>
        <Paragraph>
          Worth reading before you build a large rule set. Rules are effectively
          unlimited because they share one lookup table; exceptions cost one
          processor each, so they are the number to watch.
        </Paragraph>
      </Prose>
      <Flex flexDirection="column" gap={8}>
        {LIMITS.map((row) => (
          <Surface key={row.what} padding={16}>
            <Flex flexDirection="column" gap={4}>
              <Flex gap={12} alignItems="baseline" flexWrap="wrap">
                <Strong>{row.what}</Strong>
                <Text>{row.limit}</Text>
              </Flex>
              <Text style={{ maxWidth: 760 }}>{row.note}</Text>
            </Flex>
          </Surface>
        ))}
      </Flex>
    </Flex>
  </Flex>
);
