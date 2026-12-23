import React, { useState } from "react";
import { useHref } from "react-router-dom";
import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Code,
  ExternalLink,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { MessageContainer } from "@dynatrace/strato-components/content";
import {
  TextInput,
  Select,
  NumberInputV2 as NumberInput,
} from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";

import { appUrl } from "../../lib/appLinks";
import { HelpTip } from "../../components/HelpTip";
import { SeverityValueChip } from "../../components/SeverityBadge";
import {
  BOUND_SLOTS,
  thresholdBoundsProblem,
  type ThresholdBoundsInput,
} from "../../lib/rules/bounds";
import {
  CUSTOM_PATTERN_ID,
  THRESHOLD_PATTERN_PRESETS,
  presetById,
} from "../../lib/rules/thresholdPresets";
import { SEVERITY_LEVELS, SEVERITY_NAME } from "../../lib/severity";
import { PatternSuggestions } from "./PatternSuggestions";
import { PatternTestPanel } from "./PatternTestPanel";
import { ErrorLine } from "./shared";

/*
 * The threshold section of the rule editor (docs/05-ui-spec.md "Threshold section"): a pattern
 * picker (seeded presets or custom DPL) plus four plain number inputs for the descending
 * boundaries. Deliberately not the draggable visual threshold bar or "paste a sample, click the
 * number" generator from the spec -- those are polish; four number inputs are the intended v1,
 * matching the level of polish of the existing `SeverityPicker` elsewhere in this codebase.
 *
 * Two components, mounted one after the other by the editor: finding the number, then setting
 * what its value means. They share the pattern and bounds state, which the editor owns.
 */

const THRESHOLD_SEVERITY_LABELS = SEVERITY_LEVELS.slice(0, BOUND_SLOTS).map(
  (level) => `${SEVERITY_NAME[level]} (${level})`,
);

/** Where in event.description the number is: a preset or a custom pattern, and a way to test it. */
export function ThresholdFindSection(props: {
  /** The rule's event name, so suggestions can be scoped to it. */
  eventName: string | null;
  /** The rule's detector, if it targets one; where "use the latest event" looks first. */
  detectorId: string | null;
  /** True when the rule is keyed on an anomaly detector: shows the setup warning, not just a hint. */
  targetsDetector: boolean;
  /** Reports a reason while the pattern is known not to read a number, else null. */
  onPatternBlock: (reason: string | null) => void;
  patternPresetId: string;
  setPatternPresetId: (id: string) => void;
  parsePattern: string;
  setParsePattern: (v: string) => void;
  /** Read only to seed the boundaries the first time a preset is picked. */
  bounds: ThresholdBoundsInput;
  setBounds: (b: ThresholdBoundsInput) => void;
}) {
  const {
    eventName,
    detectorId,
    targetsDetector,
    onPatternBlock,
    patternPresetId,
    setPatternPresetId,
    parsePattern,
    setParsePattern,
    bounds,
    setBounds,
  } = props;

  const [sample, setSample] = useState("");
  const noBlock = React.useCallback(
    (reason: string | null) => onPatternBlock(reason),
    [onPatternBlock],
  );

  const selectedPreset = presetById(patternPresetId);

  const onSelectPreset = (id: string) => {
    setPatternPresetId(id);
    if (id === CUSTOM_PATTERN_ID) return;
    const preset = presetById(id);
    if (!preset) return;
    setParsePattern(preset.pattern);
    // A preset ships a representative description, so it can be tested straight away.
    setSample(preset.sampleDescription);
    // Only seed the boundary inputs the first time a preset is picked -- never clobber values
    // the user already typed (e.g. when switching presets after adjusting bounds).
    if (bounds.every((b) => b === "")) {
      setBounds(preset.defaultBounds.map(String) as ThresholdBoundsInput);
    }
  };

  // The platform address of the Help section, so the new tab opens the app on that page; the router
  // path is only the fallback outside the platform.
  const routerHref = useHref("/help?open=value-rules");
  const helpHref = appUrl("/help?open=value-rules") || routerHref;

  // The pattern and its test are the detail, not the first thing to see: shown by default only when
  // the pattern is hand-written (or came from a suggestion), and the user can open or close them.
  const [patternToggle, setPatternToggle] = useState<boolean | null>(null);
  const showPattern = patternToggle ?? patternPresetId === CUSTOM_PATTERN_ID;

  return (
    <Flex flexDirection="column" gap={16}>
      {targetsDetector && (
        <MessageContainer variant="warning">
          <MessageContainer.Description>
            <Paragraph>
              <Strong>Custom anomaly detector?</Strong> Put the value in the
              description with <Code>{"{severity}"}</Code> and keep computed
              fields out of the query.{" "}
              <ExternalLink href={helpHref}>Setup notes</ExternalLink>
            </Paragraph>
          </MessageContainer.Description>
        </MessageContainer>
      )}

      <Flex flexDirection="column" gap={8}>
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <Strong>Where is the number in event.description?</Strong>
          <HelpTip>
            The severity comes from a number inside the event&apos;s
            description, for example the 12 in &quot;error rate increased to
            12%&quot;. Pick where it is, then set which values mean which
            severity.
            {!targetsDetector && (
              <>
                {" "}
                Events from your own anomaly detector?{" "}
                <ExternalLink href={helpHref}>Setup notes</ExternalLink>
              </>
            )}
          </HelpTip>
        </Flex>
        <Flex gap={12} alignItems="flex-end" flexWrap="wrap">
          <Flex flexDirection="column" gap={2} style={{ flex: "1 1 280px" }}>
            <Select
              value={patternPresetId}
              onChange={(v) => v && onSelectPreset(v)}
            >
              <Select.Trigger width="full" />
              <Select.Content width="trigger">
                {THRESHOLD_PATTERN_PRESETS.map((p) => (
                  <Select.Option key={p.id} value={p.id}>
                    {p.label}
                  </Select.Option>
                ))}
                <Select.Option value={CUSTOM_PATTERN_ID}>
                  Custom (write your own DPL)
                </Select.Option>
              </Select.Content>
            </Select>
          </Flex>
          <PatternSuggestions
            eventName={eventName}
            onPick={(pattern, pickedSample) => {
              setPatternPresetId(CUSTOM_PATTERN_ID);
              setParsePattern(pattern);
              if (pickedSample) setSample(pickedSample);
              setPatternToggle(true);
            }}
          />
          <Button
            variant="default"
            onClick={() => setPatternToggle(!showPattern)}
            aria-expanded={showPattern}
          >
            {showPattern ? "Hide pattern and test" : "Pattern and test"}
          </Button>
        </Flex>
        {selectedPreset && !showPattern && (
          <Text>Sample: &quot;{selectedPreset.sampleDescription}&quot;</Text>
        )}
      </Flex>

      {showPattern && (
        <Flex flexDirection="column" gap={12}>
          {/* The pattern is what the compiler actually parses with, so a working one is the best
              starting point for writing your own. */}
          <Flex flexDirection="column" gap={2}>
            <Flex alignItems="center" gap={8}>
              <Paragraph>
                Pattern (DPL)
                {patternPresetId === CUSTOM_PATTERN_ID
                  ? ""
                  : " from the preset"}
              </Paragraph>
              {patternPresetId === CUSTOM_PATTERN_ID ? (
                <HelpTip>
                  Write the text that comes just before the number, then capture
                  the number as <Code>INT:sa_v</Code>. The name must be exactly
                  sa_v. The text before it is matched literally against
                  event.description. Example: for &quot;error rate increased to
                  12%&quot; use{" "}
                  <Code>DATA &apos;increased to &apos;INT:sa_v</Code>.
                </HelpTip>
              ) : (
                <HelpTip>
                  This is the pattern the app will compile:{" "}
                  <Code>
                    parse event.description, &quot;{parsePattern}&quot;
                  </Code>
                  . Pick &quot;Custom&quot; to edit it; the field keeps this
                  text as a starting point.
                </HelpTip>
              )}
            </Flex>
            <TextInput
              value={parsePattern}
              onChange={setParsePattern}
              disabled={patternPresetId !== CUSTOM_PATTERN_ID}
              placeholder="DATA 'increase of error rate to 'INT:sa_v"
            />
          </Flex>
          <PatternTestPanel
            pattern={parsePattern}
            sample={sample}
            setSample={setSample}
            eventName={eventName}
            detectorId={detectorId}
            onBlock={noBlock}
          />
        </Flex>
      )}
    </Flex>
  );
}

/** The four severity boundaries: which values of the number mean Critical down to Warning. */
export function ThresholdBoundsSection(props: {
  bounds: ThresholdBoundsInput;
  setBounds: (b: ThresholdBoundsInput) => void;
}) {
  const { bounds, setBounds } = props;
  const boundsProblemText = thresholdBoundsProblem(bounds);
  const anyFilledIn = bounds.some((b) => b !== "");

  const setBoundAt = (i: number, v: number | null) => {
    const next = [...bounds] as ThresholdBoundsInput;
    next[i] = v === null ? "" : String(v);
    setBounds(next);
  };

  return (
    <Flex flexDirection="column" gap={16}>
      <Flex flexDirection="column" gap={8}>
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <Strong>Severity by value</Strong>
          <HelpTip>
            Fill in only the severities you want: for example just Critical at
            70, and everything below 70 keeps the severity it would otherwise
            get. Values must get lower from Critical down to Warning. Fill in
            all four to also give values below the lowest one Information (5).
          </HelpTip>
        </Flex>
        <Flex gap={12} flexFlow="wrap">
          {THRESHOLD_SEVERITY_LABELS.map((label, i) => (
            <Flex
              key={label}
              flexDirection="column"
              gap={2}
              style={{ flex: "1 1 120px", maxWidth: 200 }}
            >
              <Flex>
                <SeverityValueChip severity={String(i + 1)}>
                  {label} &ge;
                </SeverityValueChip>
              </Flex>
              <NumberInput
                value={bounds[i] === "" ? null : Number(bounds[i])}
                onChange={(v) => setBoundAt(i, v)}
                placeholder="optional"
              />
            </Flex>
          ))}
        </Flex>
        {anyFilledIn && boundsProblemText && (
          <ErrorLine message={`Severity by value: ${boundsProblemText}.`} />
        )}
      </Flex>
    </Flex>
  );
}
