import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";

/** The bare "Pipeline" page frame the loading, error and no-access states share. */
export const PipelineShell = ({ children }: { children: React.ReactNode }) => (
  <Flex flexDirection="column" padding={24} gap={16}>
    <Heading level={2}>Pipeline</Heading>
    {children}
  </Flex>
);
