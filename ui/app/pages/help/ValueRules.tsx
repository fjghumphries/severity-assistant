import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Code,
  ExternalLink,
  Heading,
  Paragraph,
  Strong,
} from "@dynatrace/strato-components/typography";
import { CodeSnippet } from "@dynatrace/strato-components/content";

import { Prose } from "../../components/Prose";
import {
  DETECTOR_CHECK,
  DETECTOR_PATTERN,
  DETECTOR_QUERY,
  DETECTOR_TEMPLATE,
} from "./content";

/** Worked example for "severity from a number": a custom detector, the rule, and a check query. */
export const ValueRules = () => (
  <Flex flexDirection="column" gap={16}>
    <Heading level={4}>
      Severity from a number: set up your own detector first
    </Heading>

    <Flex flexDirection="column" gap={16}>
      <Prose>
        <Paragraph>
          A rule can read a number from the event description. Events that
          Dynatrace Intelligence writes itself, such as the failure rate of a
          service, update their description as the problem develops, so a rule
          follows them with no setup.
          <Strong> Your own anomaly detector</Strong> (a custom alert) needs a
          few settings, and one thing to avoid.
        </Paragraph>
      </Prose>

      <Heading level={4}>What to avoid</Heading>
      <Prose>
        <Paragraph>
          Do not add fields to the detector&apos;s query to get the number into
          the text, such as <Code>fieldsAdd max_cpu = arrayMax(cpu_usage)</Code>
          . It works, but a changing value in the query result counts as a new
          timeseries, so Dynatrace opens a new alert, and with it a new problem,
          every time the value changes. On a test tenant a detector that
          evaluated every minute opened a problem per minute. Dynatrace&apos;s{" "}
          <ExternalLink href="https://docs.dynatrace.com/docs/dynatrace-intelligence/anomaly-detection/anomaly-detection-app/anomaly-detection-dql-best-practice">
            DQL best practices
          </ExternalLink>{" "}
          for custom alerts say the same: keep dimensions stable.
        </Paragraph>
      </Prose>

      <Heading level={4}>1. Query: keep it plain</Heading>
      <Prose>
        <Paragraph>
          Group by the fields your labels use (tier, business unit and so on)
          and nothing computed.
        </Paragraph>
      </Prose>
      <CodeSnippet language="dql">{DETECTOR_QUERY}</CodeSnippet>

      <Heading level={4}>2. Alert condition</Heading>
      <Prose>
        <Paragraph>
          Use a static threshold on the series, for example{" "}
          <Code>ABOVE 90</Code>. It only decides when the detector raises an
          event; the rules in this app decide its severity from the number.
        </Paragraph>
      </Prose>

      <Heading level={4}>
        3. Event template: the {"{severity}"} placeholder
      </Heading>
      <Prose>
        <Paragraph>
          In the detector&apos;s event properties, put the value in the
          description after a fixed label, using the <Code>{"{severity}"}</Code>{" "}
          placeholder. It holds the metric value that opened the alert.
        </Paragraph>
      </Prose>
      <CodeSnippet language="yaml">{DETECTOR_TEMPLATE}</CodeSnippet>
      <Prose>
        <Paragraph>
          <Strong>It does not follow an escalation.</Strong> The text keeps the
          value from the moment the alert opened, even if the metric climbs
          later, so a rule sees how bad it was at the start. If you need the
          severity to follow an escalation of a custom alert, use one detector
          per level (a second one with the higher threshold) and give each its
          own rule.
        </Paragraph>
        <Paragraph>
          Events of type <Code>CUSTOM_ALERT</Code> are not merged into existing
          problems by default. With one event per alert that usually does not
          matter; if you still see several problems for one condition, add the
          event property <Code>dt.davis.is_merging_allowed</Code> with the value{" "}
          <Code>true</Code>.
        </Paragraph>
      </Prose>

      <Heading level={4}>4. Rule in this app</Heading>
      <Prose>
        <Paragraph>
          Add a rule for the detector, choose &quot;severity by value&quot;, and
          use a pattern that starts at the label:
        </Paragraph>
      </Prose>
      <CodeSnippet language="log">{DETECTOR_PATTERN}</CodeSnippet>
      <Prose>
        <Paragraph>
          Then set the bounds, for example 95, 90 and 80 for Critical, Major and
          Minor. Per-team thresholds are exceptions with label conditions on the
          same rule. The editor tests the pattern on a real description
          (&quot;Use the latest event&quot;) and does not let you save one that
          reads nothing.
        </Paragraph>
      </Prose>

      <Heading level={4}>5. Check it</Heading>
      <Prose>
        <Paragraph>
          After the detector has fired, look at its events: there should be one
          event per host while the condition lasts, and the description should
          hold a real number.
        </Paragraph>
      </Prose>
      <CodeSnippet language="dql">{DETECTOR_CHECK}</CodeSnippet>
    </Flex>
  </Flex>
);
