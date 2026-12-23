import React from "react";
import { useNavigate } from "react-router-dom";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import { Heading, Strong, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";

import {
  InsidePipelineDiagram,
  JourneyDiagram,
  ProfilesDiagram,
} from "../../components/Diagrams";
import { Prose } from "../../components/Prose";
import { STEPS } from "../../components/steps";
import { useRegistry } from "../../lib/config/useRegistry";
import { usableRoles } from "../../lib/types/registry";

/** A diagram with a heading and a sentence on what to take from it. */
const Figure = ({
  title,
  caption,
  children,
}: {
  title: string;
  caption: string;
  children: React.ReactNode;
}) => (
  <Flex flexDirection="column" gap={12}>
    <Heading level={3}>{title}</Heading>
    <Prose>{caption}</Prose>
    <Surface padding={24}>{children}</Surface>
  </Flex>
);

/** Step zero: the labels must be mapped and saved before a rule can use them. */
const InitialSetup = () => {
  const navigate = useNavigate();
  const { registry, isLoading, isError } = useRegistry();
  if (isLoading || isError) return null;
  const labels = usableRoles(registry?.roles ?? []);
  const done = labels.length > 0;
  return (
    <Surface padding={24}>
      <Flex flexDirection="column" gap={12}>
        <Heading level={3}>
          {done ? "Setup: done" : "Setup: not finished"}
        </Heading>
        <Prose>
          {done
            ? `${labels.length} labels are saved (${labels
                .map((l) => l.label)
                .join(
                  ", ",
                )}). You can run the setup again at any time; it shows your current values and changes nothing until you save.`
            : "A one-minute setup: say which tenant field holds each label and which events the app takes. You can skip it and come back; the rest of the app tells you what is missing."}
        </Prose>
        <Flex>
          <Button
            variant={done ? "emphasized" : "accent"}
            onClick={() => navigate("/setup")}
          >
            {done ? "Run setup again" : "Finish setup"}
          </Button>
        </Flex>
      </Flex>
    </Surface>
  );
};

/** Setup state, the three diagrams and the four steps. */
export const Overview = () => {
  const navigate = useNavigate();
  return (
    <>
      <>
        <InitialSetup />
        <Flex flexDirection="column" gap={16}>
          <Heading level={4}>How it works, in three diagrams</Heading>

          <Flex flexDirection="column" gap={32}>
            <Figure
              title="The journey of an event"
              caption="An event is raised, a route decides which pipeline sees it, the pipeline applies your rules, and the event is stored with a severity. The problem then takes the most severe of its events, and a workflow can act on that."
            >
              <JourneyDiagram />
            </Figure>

            <Figure
              title="What your rules become"
              caption="Inside the pipeline there are only three ideas. A rule gives an event or detector one severity for everyone. Exceptions override it for particular labels, in the order you set. The last step writes the result."
            >
              <InsidePipelineDiagram />
            </Figure>

            <Figure
              title="One team, its own rules"
              caption="Each profile has its own route, matched in order, so a team can have its own severities without touching anyone else. An event goes to the first route that matches it; the rest is left as it was."
            >
              <ProfilesDiagram />
            </Figure>
          </Flex>
        </Flex>
        <Flex flexDirection="column" gap={16}>
          <Heading level={3}>Four steps</Heading>
          <Flex gap={16} flexWrap="wrap">
            {STEPS.map((step) => (
              <Surface
                key={step.path}
                padding={24}
                style={{ flex: "1 1 220px" }}
              >
                <Flex
                  flexDirection="column"
                  gap={12}
                  style={{ height: "100%" }}
                  justifyContent="space-between"
                >
                  <Flex flexDirection="column" gap={8}>
                    <Strong>
                      {step.n}. {step.title}
                    </Strong>
                    <Text>{step.blurb}</Text>
                  </Flex>
                  <Flex>
                    <Button
                      variant="emphasized"
                      onClick={() => navigate(step.path)}
                    >
                      Open
                    </Button>
                  </Flex>
                </Flex>
              </Surface>
            ))}
          </Flex>
        </Flex>
      </>
    </>
  );
};
