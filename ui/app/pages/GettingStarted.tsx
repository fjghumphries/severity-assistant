import React from "react";
import { useSearchParams } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";

import { Prose } from "../components/Prose";
import { NavList, type NavListItem } from "../components/NavList";
import { Limits } from "./help/Limits";
import { Overview } from "./help/Overview";
import { Questions } from "./help/Questions";
import { ValueRules } from "./help/ValueRules";

type HelpSection = "overview" | "value-rules" | "questions" | "limits";

const HELP_SECTIONS: NavListItem<HelpSection>[] = [
  { id: "overview", label: "Overview" },
  { id: "value-rules", label: "Severity from a number" },
  { id: "questions", label: "Questions" },
  { id: "limits", label: "Limits" },
];

/** Why the app exists, how an event flows through it, and the questions users are likely to ask. */
export const GettingStarted = () => {
  const [params] = useSearchParams();
  // A link such as /help?open=value-rules opens that topic directly.
  const [section, setSection] = React.useState<HelpSection>(
    params.get("open") === "value-rules" ? "value-rules" : "overview",
  );
  return (
    <Flex flexDirection="column" padding={24} gap={16}>
      <Flex flexDirection="column" gap={8}>
        <Heading level={3}>Help</Heading>
        <Prose>
          Severity Assistant decides how severe each event is from rules you
          write in business terms, and generates and manages the pipeline and
          route that apply them.
        </Prose>
      </Flex>

      <Flex gap={32} flexWrap="wrap" alignItems="flex-start">
        <div style={{ flex: "0 0 220px" }}>
          <NavList
            label="Help topics"
            items={HELP_SECTIONS}
            selected={section}
            onSelect={setSection}
          />
        </div>
        <Flex
          flexDirection="column"
          gap={32}
          style={{ flex: "1 1 520px", minWidth: 0 }}
        >
          {section === "overview" && <Overview />}
          {section === "value-rules" && <ValueRules />}
          {section === "questions" && <Questions />}
          {section === "limits" && <Limits />}
        </Flex>
      </Flex>
    </Flex>
  );
};
