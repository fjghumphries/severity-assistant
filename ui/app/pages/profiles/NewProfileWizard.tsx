import { errorText } from "../../lib/errorText";
import React, { useMemo, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Code,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Select, TextInput } from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";
import { Modal } from "@dynatrace/strato-components/overlays";

import { matcherProblems } from "../../lib/compiler/syntax";
import { labelMatcher } from "../../lib/config/matcherPresets";
import { listProfiles, newProfile } from "../../lib/config/profiles";
import { SEVERITY_RE } from "../../lib/config/validateRule";
import {
  usableRoles,
  type Profile,
  type RoleRegistry,
} from "../../lib/types/registry";

interface Props {
  /** The registry including the profiles drafted so far, so a new id never collides. */
  registry: RoleRegistry;
  /** Stores the profile; rejects with the reason if it could not be saved. */
  onCreate: (profile: Profile, options: { catchAll: boolean }) => Promise<void>;
  onClose: () => void;
}

type Take = "label" | "custom" | "catchall";

const STEPS = ["Name", "Which events", "Review"];

/**
 * Creating a profile as three short steps in a dialog, so nothing is left to find at the bottom of
 * a page: a name, which events the profile takes (the one field that must be right, so it is built
 * from a label and a value rather than typed), and what to do when no rule matches. Everything
 * else (security context) keeps its safe default and is editable afterwards.
 *
 * Mounted only while open, so its state starts fresh each time.
 */
export const NewProfileWizard = ({ registry, onCreate, onClose }: Props) => {
  const roles = usableRoles(registry.roles);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [take, setTake] = useState<Take>(roles.length > 0 ? "label" : "custom");
  const [roleId, setRoleId] = useState<string | null>(roles[0]?.role ?? null);
  const [value, setValue] = useState("");
  const [custom, setCustom] = useState("");
  const [fallback, setFallback] = useState<"leave" | "set">("leave");
  const [fallbackValue, setFallbackValue] = useState("3");
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const role = roles.find((r) => r.role === roleId) ?? null;
  const matcher =
    take === "catchall"
      ? "true"
      : take === "label"
        ? role && value.trim()
          ? labelMatcher(role.field, value)
          : ""
        : custom.trim();
  const existingCatchAll = listProfiles(registry).find((p) => p.catchAll);
  const problems = useMemo(
    () => (matcher ? matcherProblems(matcher) : []),
    [matcher],
  );

  const stepOk =
    step === 0
      ? name.trim() !== ""
      : step === 1
        ? matcher !== "" && problems.length === 0
        : fallback === "leave" || SEVERITY_RE.test(fallbackValue);

  const create = () => {
    const base = newProfile(name, registry);
    const profile: Profile = {
      ...base,
      routeMatcher: matcher,
      defaultSeverity:
        fallback === "leave"
          ? { mode: "leave" }
          : { mode: "set", value: fallbackValue },
    };
    setState("saving");
    setError(null);
    onCreate(profile, { catchAll: take === "catchall" })
      .then(onClose)
      .catch((e: Error) => {
        setState("error");
        setError(errorText(e));
      });
  };

  return (
    <Modal
      title="New profile"
      show
      size="medium"
      onDismiss={onClose}
      footer={
        <Flex alignItems="center" gap={12}>
          {step < 2 ? (
            <Button
              variant="accent"
              color="primary"
              disabled={!stepOk}
              onClick={() => setStep(step + 1)}
            >
              Next
            </Button>
          ) : (
            <Button
              variant="accent"
              color="primary"
              disabled={!stepOk || state === "saving"}
              onClick={create}
            >
              {state === "saving" ? "Creating..." : "Create profile"}
            </Button>
          )}
          {step > 0 && (
            <Button variant="emphasized" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          <Button variant="emphasized" onClick={onClose}>
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={24}>
        <Text>
          Step {step + 1} of {STEPS.length}: <Strong>{STEPS[step]}</Strong>
        </Text>

        {step === 0 && (
          <Flex flexDirection="column" gap={8}>
            <Paragraph>What is this profile for?</Paragraph>
            <TextInput
              value={name}
              placeholder="e.g. Team Alpha"
              onChange={setName}
            />
            <Text>
              A profile is its own set of severity rules, with its own pipeline
              and route. Everyone else keeps the current behaviour.
            </Text>
          </Flex>
        )}

        {step === 1 && (
          <Flex flexDirection="column" gap={16}>
            <Paragraph>Which events should it match?</Paragraph>
            <Select value={take} onChange={(v) => v && setTake(v)}>
              <Select.Content>
                {roles.length > 0 && (
                  <Select.Option value="label">
                    Events with a certain label value
                  </Select.Option>
                )}
                <Select.Option value="custom">
                  A custom matcher (advanced)
                </Select.Option>
                <Select.Option value="catchall">
                  Catch-all: every event no other profile takes
                </Select.Option>
              </Select.Content>
            </Select>

            {take === "catchall" ? (
              <Flex flexDirection="column" gap={8}>
                <Text>
                  A catch-all takes whatever the other profiles do not, so it is
                  always placed after them: a specific profile always wins.
                  There can be only one.
                </Text>
                {existingCatchAll && (
                  <Strong>
                    {existingCatchAll.name} is the catch-all now. Creating this
                    one moves the catch-all to it.
                  </Strong>
                )}
              </Flex>
            ) : take === "label" ? (
              <Flex gap={12} flexWrap="wrap" alignItems="flex-end">
                <Flex flexDirection="column" gap={2} style={{ minWidth: 200 }}>
                  <Paragraph>Label</Paragraph>
                  <Select value={roleId} onChange={(v) => setRoleId(v ?? null)}>
                    <Select.Content>
                      {roles.map((r) => (
                        <Select.Option key={r.role} value={r.role}>
                          {r.label}
                        </Select.Option>
                      ))}
                    </Select.Content>
                  </Select>
                </Flex>
                <Flex flexDirection="column" gap={2} style={{ minWidth: 200 }}>
                  <Paragraph>Equals</Paragraph>
                  <TextInput
                    value={value}
                    placeholder="e.g. bu1"
                    onChange={setValue}
                  />
                </Flex>
              </Flex>
            ) : (
              <Flex flexDirection="column" gap={2}>
                <TextInput
                  value={custom}
                  placeholder='matchesValue(primary_tags.bu, "bu1")'
                  onChange={setCustom}
                />
                <Text>
                  Allowed functions: matchesValue, matchesPhrase, isNull,
                  isNotNull.
                </Text>
              </Flex>
            )}

            {matcher && (
              <Text>
                Matcher: <Code>{matcher}</Code>
              </Text>
            )}
            {problems.map((p, i) => (
              <Text key={i}>{p}</Text>
            ))}
            <Text>
              Routing is first match wins, so this profile only receives events
              that no enabled route above it already took.
            </Text>
          </Flex>
        )}

        {step === 2 && (
          <Flex flexDirection="column" gap={16}>
            <Paragraph>Events with no rule</Paragraph>
            <Flex gap={12} flexWrap="wrap" alignItems="flex-end">
              <Select value={fallback} onChange={(v) => v && setFallback(v)}>
                <Select.Content>
                  <Select.Option value="leave">
                    Leave its severity untouched
                  </Select.Option>
                  <Select.Option value="set">
                    Set a severity for them
                  </Select.Option>
                </Select.Content>
              </Select>
              {fallback === "set" && (
                <Flex flexDirection="column" gap={2} style={{ width: 120 }}>
                  <Paragraph>Severity (1-5)</Paragraph>
                  <TextInput
                    value={fallbackValue}
                    onChange={setFallbackValue}
                  />
                </Flex>
              )}
            </Flex>

            <Flex flexDirection="column" gap={4}>
              <Text>
                <Strong>Name:</Strong> {name.trim()}
              </Text>
              <Text>
                <Strong>Matches:</Strong> <Code>{matcher}</Code>
              </Text>
              <Text>
                Nothing is deployed or routed yet. Add rules, then deploy and
                enable the route from the Pipeline step.
              </Text>
            </Flex>
            {state === "error" && error && <Text>{error}</Text>}
          </Flex>
        )}
      </Flex>
    </Modal>
  );
};
