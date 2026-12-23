import { errorText } from "../../lib/errorText";
import React, { useState } from "react";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import {
  TextInput,
  Select,
  ToggleButtonGroup,
} from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";
import Colors from "@dynatrace/strato-design-tokens/colors";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { RoleRegistry, usableRoles } from "../../lib/types/registry";
import { Rule, RuleCondition, RuleType } from "../../lib/types/rule";
import { AnomalyDetectorOption } from "../../lib/queries/useAnomalyDetectors";
import { EventCatalogueEntry } from "../../lib/queries/derive";
import { HelpTip } from "../../components/HelpTip";
import { severityText } from "../../components/SeverityBadge";
import { EventNameField } from "./EventPicker";
import type { EventNameMatch } from "../../lib/rules/eventNameMatch";
import type { MatchMode } from "../../lib/rules/candidate";
import { SEVERITY_LEVELS } from "../../lib/severity";

/** Sentinel for "(no role condition)" in a Role select -- Select.Option values must be
 * strings, so `null` (the real "no role" state) can't be used as an option value directly. */
const NO_ROLE_VALUE = "__none__";

type SaveState = "idle" | "saving" | "error";

export const ErrorLine = ({ message }: { message: string }) => (
  <Paragraph style={{ color: Colors.Text.Critical.Default }}>
    <CriticalIcon /> {message}
  </Paragraph>
);

/**
 * Event-name / detector target picker of the rule editor, for rules and exceptions alike
 * (creatable combobox with suggestions, docs/05-ui-spec.md).
 */
export function TargetPicker(props: {
  matchMode: MatchMode;
  setMatchMode: (m: MatchMode) => void;
  eventName: string;
  setEventName: (v: string) => void;
  eventNameMatch: EventNameMatch;
  setEventNameMatch: (m: EventNameMatch) => void;
  detectorId: string | null;
  setDetectorId: (v: string | null) => void;
  eventCatalogue: EventCatalogueEntry[];
  detectors: AnomalyDetectorOption[];
  eventNameBlankHint: string;
  /** Event names already targeted by another rule in this profile. */
  usedTargets: Set<string>;
}) {
  const {
    matchMode,
    setMatchMode,
    eventName,
    setEventName,
    eventNameMatch,
    setEventNameMatch,
    detectorId,
    setDetectorId,
    eventCatalogue,
    detectors,
    eventNameBlankHint,
    usedTargets,
  } = props;

  return (
    <>
      <Flex flexDirection="column" gap={4}>
        <Flex alignItems="center" gap={12} flexWrap="wrap">
          <Paragraph>Match on</Paragraph>
          <ToggleButtonGroup
            value={matchMode}
            onChange={(v) => setMatchMode(v as MatchMode)}
          >
            <ToggleButtonGroup.Item value="event">
              Event name
            </ToggleButtonGroup.Item>
            <ToggleButtonGroup.Item value="detector">
              Anomaly detector
            </ToggleButtonGroup.Item>
          </ToggleButtonGroup>
          <HelpTip>
            Prefer &quot;Anomaly detector&quot; for custom-metric alerts --
            their event name can bake in a literal value (like a static
            threshold, e.g. &quot;CPU is above the static 90% threshold&quot;)
            that silently stops matching if the detector is later reconfigured.
            Detector identity stays stable across those edits.
          </HelpTip>
        </Flex>
      </Flex>

      {matchMode === "event" ? (
        <EventNameField
          eventName={eventName}
          setEventName={setEventName}
          match={eventNameMatch}
          setMatch={setEventNameMatch}
          detectorLabel={(id) =>
            detectors.find((d) => d.objectId === id)?.name ?? null
          }
          onUseDetector={(id) => {
            setMatchMode("detector");
            setDetectorId(id);
          }}
          placeholder={eventNameBlankHint}
          usedTargets={usedTargets}
          eventCatalogue={eventCatalogue}
        />
      ) : (
        <Flex flexDirection="column" gap={2}>
          <Paragraph>Anomaly detector</Paragraph>
          <Select
            value={detectorId ?? undefined}
            onChange={(v) => {
              // An empty list means "still loading" or "could not read": a change event then is not
              // the user clearing the choice, and must not wipe a detector that was preselected.
              if (v === undefined && detectors.length === 0) return;
              setDetectorId(v ?? null);
            }}
          >
            <Select.Trigger width="full" />
            <Select.Filter />
            <Select.Content width="trigger">
              {detectors.map((d) => (
                <Select.Option key={d.objectId} value={d.objectId}>
                  {d.enabled === false ? `${d.name} (off)` : d.name}
                </Select.Option>
              ))}
            </Select.Content>
          </Select>
          {detectors.length === 0 && (
            <HelpTip>No anomaly detectors found (or still loading).</HelpTip>
          )}
        </Flex>
      )}
    </>
  );
}

/** A single role+value editor row, used by the Exceptions repeatable condition editor. */
export function ConditionRow(props: {
  registry: RoleRegistry;
  condition: RuleCondition;
  otherUsedRoles: string[];
  onChange: (next: RuleCondition) => void;
  onRemove: () => void;
}) {
  const { registry, condition, otherUsedRoles, onChange, onRemove } = props;
  const roles = usableRoles(registry?.roles ?? []);

  return (
    <Flex gap={16} flexFlow="wrap" alignItems="flex-end">
      <Flex flexDirection="column" gap={2} style={{ minWidth: 200, flex: 1 }}>
        <Paragraph>Role</Paragraph>
        <Select
          value={condition.role ?? NO_ROLE_VALUE}
          onChange={(v) =>
            onChange({
              ...condition,
              role: !v || v === NO_ROLE_VALUE ? null : v,
            })
          }
        >
          <Select.Trigger width="full" />
          <Select.Content width="trigger">
            <Select.Option value={NO_ROLE_VALUE}>(unused)</Select.Option>
            {roles.map((r) => (
              <Select.Option
                key={r.role}
                value={r.role}
                disabled={otherUsedRoles.includes(r.role)}
              >
                {r.label}
              </Select.Option>
            ))}
          </Select.Content>
        </Select>
      </Flex>
      <Flex flexDirection="column" gap={2} style={{ minWidth: 160, flex: 1 }}>
        <Paragraph>Value (blank = not set)</Paragraph>
        <TextInput
          value={condition.value ?? ""}
          onChange={(v) => onChange({ ...condition, value: v })}
          disabled={condition.role === null}
        />
      </Flex>
      <Button variant="emphasized" onClick={onRemove}>
        Remove
      </Button>
    </Flex>
  );
}

/** Severity picker: a plain Select (the colour-coded five-chip picker of docs/05 is deferred). */
export function SeverityPicker(props: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Select value={props.value} onChange={(v) => v && props.onChange(v)}>
      <Select.Trigger width="full" />
      <Select.Content width="trigger">
        {SEVERITY_LEVELS.map((s) => (
          <Select.Option key={s} value={s}>
            {severityText(s)}
          </Select.Option>
        ))}
      </Select.Content>
    </Select>
  );
}

/**
 * First choice in the rule editor (docs/05-ui-spec.md "How should severity be decided?"),
 * shared by Defaults and Exceptions -- a threshold rule is just an alternate way of deciding
 * severity for either family, not a third rule category.
 */
export function RuleTypePicker(props: {
  value: RuleType;
  onChange: (v: RuleType) => void;
}) {
  return (
    <Flex alignItems="center" gap={12} flexWrap="wrap">
      <Paragraph>Severity</Paragraph>
      <ToggleButtonGroup
        value={props.value}
        onChange={(v) => props.onChange(v as RuleType)}
      >
        <ToggleButtonGroup.Item value="keyed">Fixed</ToggleButtonGroup.Item>
        <ToggleButtonGroup.Item value="threshold">
          From a number in the event
        </ToggleButtonGroup.Item>
      </ToggleButtonGroup>
      <HelpTip>
        Fixed: the same severity whenever the event and labels match. From a
        number: read a value from the event description and map ranges to
        severities 1-5.
      </HelpTip>
    </Flex>
  );
}

export function useSaveHandler(persist: (next: Rule[]) => Promise<void>) {
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);

  const run = async (next: Rule[]) => {
    setSaveState("saving");
    setSaveError(null);
    try {
      await persist(next);
      setSaveState("idle");
      return true;
    } catch (e) {
      setSaveState("error");
      setSaveError(errorText(e));
      return false;
    }
  };

  return { saveState, saveError, run };
}
