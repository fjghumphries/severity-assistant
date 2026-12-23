import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Text,
} from "@dynatrace/strato-components/typography";
import { TextInput } from "@dynatrace/strato-components/forms";
import { Accordion } from "@dynatrace/strato-components/content";

import { FAQ, TOPIC_ORDER } from "./content";

/** The FAQ, grouped by topic, with a filter box. Filtering matches the question text. */
export const Questions = () => {
  const [filter, setFilter] = React.useState("");
  const needle = filter.trim().toLowerCase();
  const shown = FAQ.map((item, i) => ({ item, i })).filter(
    ({ item }) => needle === "" || item.q.toLowerCase().includes(needle),
  );
  return (
    <Flex flexDirection="column" gap={16}>
      <Heading level={3}>Questions</Heading>
      <Flex style={{ maxWidth: 420 }}>
        <TextInput
          value={filter}
          onChange={setFilter}
          placeholder="Filter the questions..."
        />
      </Flex>
      {shown.length === 0 && <Text>No question matches that.</Text>}
      {TOPIC_ORDER.map((topic) => {
        const items = shown.filter(({ item }) => item.topic === topic);
        if (items.length === 0) return null;
        return (
          <Flex key={topic} flexDirection="column" gap={8}>
            <Heading level={4}>{topic}</Heading>
            <Accordion>
              {items.map(({ item, i }) => (
                <Accordion.Section key={i} id={`faq-${i}`}>
                  <Accordion.SectionLabel>{item.q}</Accordion.SectionLabel>
                  <Accordion.SectionContent>
                    <Paragraph style={{ maxWidth: 760 }}>{item.a}</Paragraph>
                  </Accordion.SectionContent>
                </Accordion.Section>
              ))}
            </Accordion>
          </Flex>
        );
      })}
    </Flex>
  );
};
