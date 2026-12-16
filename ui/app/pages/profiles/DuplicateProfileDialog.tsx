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

import {
  duplicateMatcherProblems,
  duplicateNameProblems,
} from "../../lib/config/duplicateProfile";
import type { RoleRegistry } from "../../lib/types/registry";

interface Props {
  /** The registry including the profiles drafted so far, so a name or matcher never clashes. */
  registry: RoleRegistry;
  source: { name: string; matcher: string };
  /** Creates the copy; rejects with the reason if it could not be done. */
  onDuplicate: (name: string, matcher: string) => Promise<void>;
  onClose: () => void;
}

type Take = "label" | "custom";

const quote = (v: string) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

/**
 * Duplicate a profile: a name and a NEW matcher, nothing else to decide. The matcher starts as the
 * source's, which is refused until it is changed, so the copy cannot take the same events as the
 * original. Mounted only while open, so its state starts fresh each time.
 */
export const DuplicateProfileDialog = ({
  registry,
  source,
  onDuplicate,
  onClose,
}: Props) => {
  const roles = registry.roles.filter(
    (r) => r.enabled && r.cardinality === "single",
  );
  const [name, setName] = useState(`${source.name} copy`);
  const [take, setTake] = useState<Take>("custom");
  const [roleId, setRoleId] = useState<string | null>(roles[0]?.role ?? null);
  const [value, setValue] = useState("");
  // A source that takes every event has no matcher worth starting from.
  const [custom, setCustom] = useState(
    source.matcher.trim() === "true" ? "" : source.matcher,
  );
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const role = roles.find((r) => r.role === roleId) ?? null;
  const matcher =
    take === "label"
      ? role && value.trim()
        ? `matchesValue(${role.field}, "${quote(value.trim())}")`
        : ""
      : custom.trim();
  const nameProblems = useMemo(
    () => duplicateNameProblems(registry, name),
    [registry, name],
  );
  const matcherProblems = useMemo(
    () => duplicateMatcherProblems(registry, matcher),
    [registry, matcher],
  );
  const ok = nameProblems.length === 0 && matcherProblems.length === 0;

  const create = () => {
    setState("saving");
    setError(null);
    onDuplicate(name.trim(), matcher)
      .then(onClose)
      .catch((e: Error) => {
        setState("error");
        setError(e.message);
      });
  };

  return (
    <Modal
      title={`Duplicate "${source.name}"`}
      show
      size="medium"
      onDismiss={onClose}
      footer={
        <Flex alignItems="center" gap={12}>
          <Button
            variant="accent"
            color="primary"
            disabled={!ok || state === "saving"}
            onClick={create}
          >
            {state === "saving" ? "Duplicating..." : "Duplicate profile"}
          </Button>
          <Button variant="emphasized" onClick={onClose}>
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={16}>
        <Text>
          The copy gets its own pipeline and starts with copies of this
          profile&apos;s rules and exceptions, its fallback severity and its
          security context. It is not deployed and has no route, so nothing
          changes until you publish it and turn its route on.
        </Text>

        <Flex flexDirection="column" gap={2} style={{ maxWidth: 360 }}>
          <Paragraph>Name</Paragraph>
          <TextInput value={name} onChange={setName} />
          {name !== `${source.name} copy` &&
            nameProblems.map((p, i) => <Text key={i}>{p}</Text>)}
        </Flex>

        <Flex flexDirection="column" gap={8}>
          <Paragraph>
            <Strong>Which events does the copy take?</Strong> It must differ
            from every other profile&apos;s matcher.
          </Paragraph>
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
            </Select.Content>
          </Select>
          {take === "label" ? (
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
                  placeholder="e.g. bu2"
                  onChange={setValue}
                />
              </Flex>
            </Flex>
          ) : (
            <Flex flexDirection="column" gap={2}>
              <TextInput
                value={custom}
                placeholder='matchesValue(primary_tags.bu, "bu2")'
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
          {matcherProblems.map((p, i) => (
            <Text key={i}>{p}</Text>
          ))}
        </Flex>
        {state === "error" && error && <Text>{error}</Text>}
      </Flex>
    </Modal>
  );
};
