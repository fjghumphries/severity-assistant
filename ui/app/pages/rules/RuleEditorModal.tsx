import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCurrentUserDetails } from "@dynatrace-sdk/app-environment";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { TextInput } from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";
import { Modal } from "@dynatrace/strato-components/overlays";

import { StepRow } from "../../components/StepRow";
import { Notice } from "../../components/Notice";
import { detectorStatus } from "../../lib/rules/staleDetectors";
import { severityText } from "../../components/SeverityBadge";
import type { StepState } from "../../components/steps";

import {
  buildCandidate,
  type FormValues,
  type RuleKind,
} from "../../lib/rules/candidate";
import type { EventCatalogueEntry } from "../../lib/queries/derive";
import type { AnomalyDetectorOption } from "../../lib/queries/useAnomalyDetectors";
import type { RoleRegistry } from "../../lib/types/registry";
import {
  eventTargetKey,
  matchOf,
  targetText,
  type EventNameMatch,
} from "../../lib/rules/eventNameMatch";
import {
  getConditions,
  isException,
  type Rule,
  type RuleCondition,
  type RuleType,
} from "../../lib/types/rule";
import {
  ConditionRow,
  conditionsSummary,
  usableRoles,
  CUSTOM_PATTERN_ID,
  deriveRuleName,
  EMPTY_THRESHOLD_BOUNDS,
  ErrorLine,
  findPresetForPattern,
  formatThresholdBoundsInput,
  type MatchMode,
  parseThresholdBoundsInput,
  RuleTypePicker,
  SeverityPicker,
  TargetPicker,
  type ThresholdBoundsInput,
  ThresholdEditor,
  useSaveHandler,
} from "./shared";

const emptyCondition = (): RuleCondition => ({ role: null, value: "" });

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
  const navigate = useNavigate();
  const { kind, editing, target } = request;
  const isDefault = kind === "default";

  // A rule named automatically ("Detector: CPU Custom", or the event name) is not shown as a typed
  // name when edited: otherwise choosing another target would keep the old target's name.
  const [name, setName] = useState(() => {
    if (!editing) return "";
    const auto = deriveRuleName({
      typedName: "",
      matchMode: editing.detector_id !== null ? "detector" : "event",
      eventName: editing.event_name ?? "",
      detectorId: editing.detector_id,
      detectorName,
      conditionsSummaryText: isException(editing)
        ? conditionsSummary(registry, editing)
        : undefined,
    });
    const looksAuto =
      editing.name === auto ||
      (editing.detector_id !== null && editing.name.startsWith("Detector: "));
    return looksAuto ? "" : editing.name;
  });
  const [matchMode, setMatchMode] = useState<MatchMode>(
    editing
      ? editing.detector_id !== null
        ? "detector"
        : "event"
      : target?.detectorId
        ? "detector"
        : "event",
  );
  const [eventName, setEventName] = useState(
    editing?.event_name ?? target?.eventName ?? "",
  );
  const [eventNameMatch, setEventNameMatch] = useState<EventNameMatch>(
    matchOf({
      event_name_match:
        editing?.event_name_match ?? target?.eventNameMatch ?? null,
    }),
  );
  const [detectorId, setDetectorId] = useState<string | null>(
    editing?.detector_id ?? target?.detectorId ?? null,
  );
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
  const [conditions, setConditions] = useState<RuleCondition[]>(() => {
    const existing = editing
      ? getConditions(editing).filter((c) => c.role !== null)
      : [];
    return existing.length > 0 ? existing : [emptyCondition()];
  });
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

  // The step that is open (0 = all closed). A rule that reads a number has two more steps.
  const [step, setStep] = useState(1);
  const totalSteps = ruleType === "threshold" ? 4 : 2;
  const matchSummary: StepState | undefined =
    matchMode === "event" && eventName.trim() !== ""
      ? {
          label: targetText(eventNameMatch, eventName.trim()),
          tone: "neutral",
        }
      : matchMode === "detector" && detectorId !== null
        ? { label: detectorName(detectorId), tone: "neutral" }
        : undefined;
  const severityStatus: StepState | undefined =
    ruleType === "keyed"
      ? { label: severityText(severity), tone: "neutral" }
      : { label: "From a number", tone: "neutral" };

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
        <StepRow
          n={1}
          title="What to match"
          status={matchSummary}
          open={step === 1}
          onToggle={() => setStep(step === 1 ? 0 : 1)}
          total={totalSteps}
          onNext={() => setStep(2)}
        >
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

            {!isDefault && (
              <Flex flexDirection="column" gap={8}>
                <Paragraph>Conditions (at least one required)</Paragraph>
                {usableRoles(registry).length === 0 && (
                  <Flex alignItems="center" gap={12} flexFlow="wrap">
                    <Paragraph>
                      No labels are set up, so there is nothing to match on. Map
                      and save your labels in Settings first.
                    </Paragraph>
                    <Button
                      variant="accent"
                      color="primary"
                      onClick={() => {
                        onClose();
                        navigate("/settings");
                      }}
                    >
                      Go to Settings
                    </Button>
                  </Flex>
                )}
                {conditions.map((c, i) => (
                  <ConditionRow
                    key={i}
                    registry={registry}
                    condition={c}
                    otherUsedRoles={conditions
                      .filter((_, idx) => idx !== i)
                      .map((cc) => cc.role)
                      .filter((r): r is string => r !== null)}
                    onChange={(next) =>
                      setConditions((prev) =>
                        prev.map((x, idx) => (idx === i ? next : x)),
                      )
                    }
                    onRemove={() =>
                      setConditions((prev) =>
                        prev.filter((_, idx) => idx !== i),
                      )
                    }
                  />
                ))}
                {/* One condition at first; the next appears once this one has a label. */}
                {conditions.length < registry.maxConditionsPerRule &&
                  conditions.every((c) => c.role !== null) && (
                    <Flex>
                      <Button
                        variant="emphasized"
                        onClick={() =>
                          setConditions((prev) => [...prev, emptyCondition()])
                        }
                      >
                        + Add another condition
                      </Button>
                    </Flex>
                  )}
              </Flex>
            )}
          </Flex>
        </StepRow>

        <StepRow
          n={2}
          title="Severity"
          status={severityStatus}
          open={step === 2}
          onToggle={() => setStep(step === 2 ? 0 : 2)}
          total={totalSteps}
          onNext={() => setStep(3)}
        >
          <Flex flexDirection="column" gap={16}>
            <RuleTypePicker value={ruleType} onChange={setRuleType} />

            {ruleType === "keyed" && (
              <Flex flexDirection="column" gap={2} style={{ maxWidth: 260 }}>
                <SeverityPicker value={severity} onChange={setSeverity} />
              </Flex>
            )}
          </Flex>
        </StepRow>

        {ruleType === "threshold" && (
          <>
            <StepRow
              n={3}
              title="Find the number in the event"
              open={step === 3}
              onToggle={() => setStep(step === 3 ? 0 : 3)}
              total={totalSteps}
              onNext={() => setStep(4)}
            >
              <ThresholdEditor
                section="find"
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
            </StepRow>
            <StepRow
              n={4}
              title="Set the values"
              open={step === 4}
              onToggle={() => setStep(step === 4 ? 0 : 4)}
              total={totalSteps}
            >
              <ThresholdEditor
                section="bounds"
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
            </StepRow>
          </>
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
