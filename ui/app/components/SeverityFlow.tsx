import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
// Strato exports the Sankey chart only with a leading underscore (internal, no stability
// promise), so it is used in this one file behind an error boundary and can be swapped out.
import { _SankeyChart as SankeyChart } from "@dynatrace/strato-components/charts";

import type { SeverityFlow as Flow } from "../lib/monitor/flow";

class Boundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Text>
        The flow chart could not be drawn. The tables and charts around it show
        the same events.
      </Text>
    ) : (
      this.props.children
    );
  }
}

/** Arrived as -> decided by -> set to, as a Sankey. Only events the app processed are in it. */
export const SeverityFlowChart = ({ flow }: { flow: Flow }) => {
  if (flow.links.length === 0) {
    return (
      <Text>
        Nothing to show yet: no event in this window has passed through the
        app&apos;s pipeline.
      </Text>
    );
  }
  return (
    <Boundary>
      <Flex flexDirection="column" gap={8}>
        <Flex justifyContent="space-between">
          <Text textStyle="small">Arrived as</Text>
          <Text textStyle="small">Decided by</Text>
          <Text textStyle="small">Set to</Text>
        </Flex>
        <SankeyChart
          data={flow.links.map((l) => ({ ...l }))}
          sourceAccessor="source"
          targetAccessor="target"
          valueAccessor="value"
          nodes={flow.nodes.map((n) => ({ ...n }))}
          nodeIdAccessor="id"
          nodeLabelAccessor="label"
          columnAccessor="column"
          height={360}
        />
      </Flex>
    </Boundary>
  );
};
