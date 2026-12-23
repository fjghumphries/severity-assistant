import React, { useMemo, useState } from "react";
import { getCurrentUserDetails } from "@dynatrace-sdk/app-environment";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { TextInput } from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";
import { Modal } from "@dynatrace/strato-components/overlays";

import { Notice } from "../../components/Notice";
import { initialTarget } from "../../lib/rules/editorTarget";
import {
  detectorIsDisabled,
  detectorStatus,
} from "../../lib/rules/staleDetectors";

import {
  buildCandidate,
  type FormValues,
  type MatchMode,
  type RuleKind,
} from "../../lib/rules/candidate";
import { initialConditions } from "../../lib/rules/conditions";
import {
  conditionsSummary,
  deriveRuleName,
  typedNameOf,
} from "../../lib/rules/ruleName";
import {
  EMPTY_THRESHOLD_BOUNDS,
  formatThresholdBoundsInput,
  parseThresholdBoundsInput,
  type ThresholdBoundsInput,
} from "../../lib/rules/bounds";
import {
  CUSTOM_PATTERN_ID,
  findPresetForPattern,
} from "../../lib/rules/thresholdPresets";
import type { EventCatalogueEntry } from "../../lib/queries/derive";
import type { AnomalyDetectorOption } from "../../lib/queries/useAnomalyDetectors";
import type { RoleRegistry } from "../../lib/types/registry";
import {
  eventTargetKey,
  targetText,
  type EventNameMatch,
} from "../../lib/rules/eventNameMatch";
import type { Rule, RuleCondition, RuleType } from "../../lib/types/rule";
import { ConditionsSection } from "./ConditionsSection";
import { EditorSection as Section } from "./EditorSection";
import {
  ErrorLine,
  RuleTypePicker,
  SeverityPicker,
  TargetPicker,
  useSaveHandler,
} from "./shared";
import {
  ThresholdBoundsSection,
  ThresholdFindSection,
} from "./ThresholdEditor";

/** What the editor opens on. `target` pre-fills a new rule, e.g. "add an exception to this event". */
export interface EditorRequest {
  kind: RuleKind;
  /** The rule being edited, or null to add. */
  editing: Rule | null;
  target?: {
    eventName?: string;
    eventNameMatch?: EventNameMatch;
    detectorId?: string;
  };
}

interface Props {
  request: EditorRequest;
  rules: Rule[];
  registry: RoleRegistry;
  eventCatalogue: EventCatalogueEntry[];
  detectors: AnomalyDetectorOption[];
  /** False while the detectors load or reading them failed: then a missing one is "unknown". */
  detectorsReadable: boolean;
  detectorName: (id: string) => string;
  persist: (next: Rule[]) => Promise<void>;
  onClose: () => void;
  /** Called with the saved rule, after it was persisted and before the dialog closes. */
  onSaved?: (rule: Rule) => void;
}

/**
 * One editor for both kinds of rule. A rule and an exception differ in
 * only two ways -- the exception has label conditions, and takes a place in the exception order --
 * so the form is shared and `kind` switches those two things.
 *
 * Mounted only while open (the parent renders it conditionally), so its state initialises from the
 * request each time instead of needing to be reset.
 */
export const RuleEditorModal = ({
  request,
  rules,
  registry,
  eventCatalogue,
  detectors,
  detectorsReadable,
  detectorName,
  persist,
  onClose,
  onSaved,
}: Props) => {
  const { kind, editing } = request;
  const isDefault = kind === "default";

  // A rule named automatically is not shown as a typed name when edited (see `typedNameOf`).
  const [name, setName] = useState(() =>
    editing ? typedNameOf(editing, registry, detectorName) : "",
  );
  // Where the editor opens (and whether the target is fixed because it came from a row) is decided
  // once, by a pure function, from the request.
  const [init] = useState(() => initialTarget(request, rules, kind));
  const [changingTarget, setChangingTarget] = useState(false);
  const [pickedMode, setMatchMode] = useState<MatchMode>(init.matchMode);
  const [pickedEventName, setEventName] = useState(init.eventName);
  const [pickedEventNameMatch, setEventNameMatch] = useState<EventNameMatch>(
    init.eventNameMatch,
  );
  const [pickedDetectorId, setDetectorId] = useState<string | null>(
    init.detectorId,
  );
  // While the target is the fixed line a row asked for, it is what the row said, whatever else
  // happens to the picker state underneath (a late-loading detector list, a stray change event):
  // an exception added on a detector row can never open or save as an event-name one.
  const pinned = init.fixed && !changingTarget;
  const matchMode = pinned ? init.matchMode : pickedMode;
  const eventName = pinned ? init.eventName : pickedEventName;
  const eventNameMatch = pinned ? init.eventNameMatch : pickedEventNameMatch;
  const detectorId = pinned ? init.detectorId : pickedDetectorId;
  const [ruleType, setRuleType] = useState<RuleType>(
    editing?.rule_type ?? "keyed",
  );
  const [severity, setSeverity] = useState(editing?.severity ?? "3");
  const [patternPresetId, setPatternPresetId] = useState<string>(
    editing?.rule_type === "threshold"
      ? findPresetForPattern(editing.parse_pattern)
      : CUSTOM_PATTERN_ID,
  );
  const [parsePattern, setParsePattern] = useState(
    editing?.parse_pattern ?? "",
  );
  const [thresholdBounds, setThresholdBounds] = useState<ThresholdBoundsInput>(
    editing?.rule_type === "threshold"
      ? parseThresholdBoundsInput(editing.threshold_bounds)
      : EMPTY_THRESHOLD_BOUNDS,
  );
  const [conditions, setConditions] = useState<RuleCondition[]>(() =>
    initialConditions(editing),
  );
  const [formIssues, setFormIssues] = useState<string[]>([]);
  // Set by the threshold editor while its pattern reads nothing from a tested description.
  const [patternBlock, setPatternBlock] = useState<string | null>(null);
  const blockedByPattern = ruleType === "threshold" && patternBlock !== null;

  const { saveState, saveError, run } = useSaveHandler(persist);

  // Event names another rule of this kind already targets, so the picker can flag a clash before
  // the save is refused. Only defaults are unique per target; exceptions may share one.
  const usedTargets = useMemo(
    () =>
      isDefault
        ? new Set(
            rules
              .filter(
                (r) =>
                  r.rule_id !== editing?.rule_id &&
                  r.event_name !== null &&
                  r.md1_role === null,
              )
              .map((r) => eventTargetKey(r)),
          )
        : new Set<string>(),
    [rules, editing, isDefault],
  );

  const submit = async () => {
    const values: FormValues = {
      kind,
      name,
      matchMode,
      eventName,
      eventNameMatch,
      detectorId,
      ruleType,
      severity,
      parsePattern,
      thresholdBounds: formatThresholdBoundsInput(thresholdBounds),
      conditions,
    };
    const result = buildCandidate({
      values,
      base: editing ?? undefined,
      rules,
      registry,
      deriveName: ({ values: v, candidate }) =>
        deriveRuleName({
          typedName: v.name,
          matchMode: v.matchMode,
          eventName: v.eventName,
          detectorId: v.detectorId,
          detectorName,
          conditionsSummaryText: isDefault
            ? undefined
            : conditionsSummary(registry, candidate),
        }),
      now: new Date(),
      userEmail: getCurrentUserDetails().email,
    });
    if (!result.ok) {
      setFormIssues(result.issues);
      return;
    }
    if (await run(result.next)) {
      onSaved?.(result.candidate);
      onClose();
    }
  };

  const noun = isDefault ? "rule" : "exception";

  return (
    <Modal
      title={`${editing ? "Edit" : "Add"} ${noun}`}
      show
      size="large"
      onDismiss={onClose}
      footer={
        <Flex alignItems="center" gap={12}>
          <Button
            variant="accent"
            color="primary"
            onClick={() => void submit()}
            disabled={saveState === "saving" || blockedByPattern}
          >
            {saveState === "saving"
              ? "Saving..."
              : editing
                ? "Save changes"
                : `Add ${noun}`}
          </Button>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          {saveState === "error" && saveError && (
            <ErrorLine message={saveError} />
          )}
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={16}>
        <Section title={isDefault ? "What to match" : "Applies to"}>
          <Flex flexDirection="column" gap={16}>
            {matchMode === "detector" &&
              editing?.detector_id &&
              detectorId === editing.detector_id &&
              detectorStatus(detectorId, detectors, detectorsReadable) ===
                "missing" && (
                <Notice tone="warning" title="This detector no longer exists">
                  The anomaly detector this rule was created for was deleted, or
                  re-created under a new id, so the rule matches nothing. Choose
                  the detector it should use now below.
                </Notice>
              )}
            {matchMode === "detector" &&
              detectorId !== null &&
              detectorIsDisabled(detectorId, detectors, detectorsReadable) && (
                <Notice tone="warning" title="This detector is switched off">
                  It raises no events, so a rule on it has nothing to act on
                  until the detector is switched on in Anomaly detection.
                </Notice>
              )}
            {pinned ? (
              <Flex alignItems="center" gap={12} flexWrap="wrap">
                <Text>
                  <Strong>
                    {matchMode === "detector" ? "Anomaly detector:" : "Event:"}
                  </Strong>{" "}
                  {matchMode === "detector" && detectorId !== null
                    ? detectorName(detectorId)
                    : targetText(eventNameMatch, eventName.trim())}
                </Text>
                <Button
                  variant="default"
                  onClick={() => setChangingTarget(true)}
                >
                  Change
                </Button>
              </Flex>
            ) : (
              <TargetPicker
                matchMode={matchMode}
                setMatchMode={setMatchMode}
                eventName={eventName}
                setEventName={setEventName}
                eventNameMatch={eventNameMatch}
                setEventNameMatch={setEventNameMatch}
                detectorId={detectorId}
                setDetectorId={setDetectorId}
                eventCatalogue={eventCatalogue}
                detectors={detectors}
                usedTargets={usedTargets}
                eventNameBlankHint={
                  isDefault
                    ? "Required for a rule -- a rule always targets one event or detector."
                    : "Optional -- leave blank to apply across every event, constrained only by the conditions below."
                }
              />
            )}
          </Flex>
        </Section>

        {!isDefault && (
          <Section title="Only when the event has (at least one)">
            <ConditionsSection
              registry={registry}
              conditions={conditions}
              setConditions={setConditions}
              onClose={onClose}
            />
          </Section>
        )}

        <Section title={isDefault ? "Severity" : "Then set severity to"} accent>
          <Flex flexDirection="column" gap={16}>
            <RuleTypePicker value={ruleType} onChange={setRuleType} />

            {ruleType === "keyed" && (
              <Flex flexDirection="column" gap={2} style={{ maxWidth: 260 }}>
                <SeverityPicker value={severity} onChange={setSeverity} />
              </Flex>
            )}
          </Flex>
        </Section>

        {ruleType === "threshold" && (
          <Section title="Where the number is, and what it means">
            <Flex flexDirection="column" gap={16}>
              <ThresholdFindSection
                eventName={matchMode === "event" ? eventName : null}
                detectorId={matchMode === "detector" ? detectorId : null}
                targetsDetector={matchMode === "detector"}
                onPatternBlock={setPatternBlock}
                patternPresetId={patternPresetId}
                setPatternPresetId={setPatternPresetId}
                parsePattern={parsePattern}
                setParsePattern={setParsePattern}
                bounds={thresholdBounds}
                setBounds={setThresholdBounds}
              />
              <ThresholdBoundsSection
                bounds={thresholdBounds}
                setBounds={setThresholdBounds}
              />
            </Flex>
          </Section>
        )}

        <Flex flexDirection="column" gap={2}>
          <Paragraph>
            Name (optional, defaults to the target
            {isDefault ? "" : " and conditions"})
          </Paragraph>
          <TextInput
            value={name}
            onChange={setName}
            placeholder={
              isDefault ? "(auto -- e.g. the event or detector name)" : "(auto)"
            }
          />
        </Flex>

        {formIssues.length > 0 && (
          <Flex flexDirection="column" gap={2}>
            {formIssues.map((msg, i) => (
              <ErrorLine key={i} message={msg} />
            ))}
          </Flex>
        )}
      </Flex>
    </Modal>
  );
};
