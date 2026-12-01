import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Heading } from "@dynatrace/strato-components/typography";
import { Select } from "@dynatrace/strato-components/forms";

import { useProfiles } from "../lib/config/ProfileContext";
import { Notice } from "./Notice";

/** For screens that work on one profile at a time (Pipeline) while "All profiles" is selected:
 * ask which one instead of silently acting on whichever was used last. */
export const ChooseProfile = ({ title }: { title: string }) => {
  const { profiles, setProfileId } = useProfiles();
  return (
    <Flex flexDirection="column" padding={32} gap={24}>
      <Heading level={2}>{title}</Heading>
      <Notice
        tone="primary"
        title={`${title} works on one profile at a time`}
        action={
          <Select<string> onChange={(v) => v && setProfileId(v)}>
            <Select.Trigger placeholder="Choose a profile" />
            <Select.Content>
              {profiles.map((p) => (
                <Select.Option key={p.id} value={p.id}>
                  {p.name}
                </Select.Option>
              ))}
            </Select.Content>
          </Select>
        }
      >
        Each profile has its own pipeline and route. Choose the one to work on.
      </Notice>
    </Flex>
  );
};
