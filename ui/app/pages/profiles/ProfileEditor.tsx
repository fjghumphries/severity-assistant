import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { Select, TextInput } from "@dynatrace/strato-components/forms";

import { MatcherField } from "../../components/MatcherField";
import type { Profile } from "../../lib/types/registry";

interface Props {
  profile: Profile;
  onChange: (patch: Partial<Profile>) => void;
  /** The catch-all matches every event nobody else takes, so its own matcher is not used. */
  hideMatcher?: boolean;
}

/** The per-profile settings: matcher, fallback severity and security context. */
export const ProfileEditor = ({
  profile: p,
  onChange,
  hideMatcher = false,
}: Props) => (
  <Flex gap={24} flexWrap="wrap">
    {!hideMatcher && (
      <MatcherField
        value={p.routeMatcher}
        onChange={(value) => onChange({ routeMatcher: value })}
      />
    )}

    <Flex flexDirection="column" gap={2} style={{ minWidth: 220 }}>
      <Paragraph>Events with no rule</Paragraph>
      <Select
        value={p.defaultSeverity.mode}
        onChange={(value) =>
          value &&
          onChange({
            defaultSeverity: { mode: value, value: p.defaultSeverity.value },
          })
        }
      >
        <Select.Content>
          <Select.Option value="leave">Leave severity untouched</Select.Option>
          <Select.Option value="set">Set a severity for them</Select.Option>
          <Select.Option value="flag">
            Set a severity and flag them
          </Select.Option>
        </Select.Content>
      </Select>
    </Flex>

    {p.defaultSeverity.mode !== "leave" && (
      <Flex flexDirection="column" gap={2} style={{ minWidth: 120 }}>
        <Paragraph>Severity for events with no rule (1-5)</Paragraph>
        <TextInput
          value={p.defaultSeverity.value ?? ""}
          onChange={(value) =>
            onChange({ defaultSeverity: { ...p.defaultSeverity, value } })
          }
        />
      </Flex>
    )}

    <Flex flexDirection="column" gap={2} style={{ minWidth: 220 }}>
      <Paragraph>Security context (dt.security_context)</Paragraph>
      <Select
        value={p.securityContext?.mode ?? "none"}
        onChange={(value) =>
          value &&
          onChange({
            securityContext: { mode: value, value: p.securityContext?.value },
          })
        }
      >
        <Select.Content>
          <Select.Option value="none">Do not set (leave as is)</Select.Option>
          <Select.Option value="field">Copy from an event field</Select.Option>
          <Select.Option value="constant">Set a fixed value</Select.Option>
        </Select.Content>
      </Select>
    </Flex>

    {p.securityContext && p.securityContext.mode !== "none" && (
      <Flex flexDirection="column" gap={2} style={{ minWidth: 240 }}>
        <Paragraph>
          {p.securityContext.mode === "field" ? "Event field" : "Value"}
        </Paragraph>
        <TextInput
          value={p.securityContext.value ?? ""}
          onChange={(value) =>
            onChange({
              securityContext: {
                mode: p.securityContext?.mode ?? "field",
                value,
              },
            })
          }
        />
      </Flex>
    )}
  </Flex>
);
