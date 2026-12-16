import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Select, TextInput } from "@dynatrace/strato-components/forms";
import { Button } from "@dynatrace/strato-components/buttons";

import { MatcherField } from "../components/MatcherField";
import { firstRunRegistry, needsSetup } from "../lib/config/firstRun";
import { SAFE_DEFAULT_MATCHER } from "../lib/config/matcherPresets";
import { DEFAULT_PROFILE_ID } from "../lib/config/profiles";
import { matcherProblems } from "../lib/compiler/syntax";
import { useRegistry, useSaveRegistry } from "../lib/config/useRegistry";
import { validateRegistry } from "../lib/config/validateRegistry";
import { isProbeableField } from "../lib/queries/fillRate";
import { useFillRates } from "../lib/queries/useFillRates";
import { newCustomRole } from "../lib/config/customRole";
import type { RoleRegistry } from "../lib/types/registry";

import { StepRow } from "../components/StepRow";
import { LabelsExplainer } from "../components/LabelsExplainer";

const STEPS = ["Welcome", "Labels", "Your first profile", "Done"] as const;

type TakeMode = "label" | "custom" | "catchall";

const quote = (v: string) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

/** `matchesValue(primary_tags.bu, "trading")` -> its field and value, else null. */
function parseLabelMatcher(
  matcher: string,
): { field: string; value: string } | null {
  const m = /^matchesValue\(\s*([^,\s]+)\s*,\s*"((?:[^"\\]|\\.)*)"\s*\)$/.exec(
    matcher.trim(),
  );
  return m ? { field: m[1], value: m[2].replace(/\\(.)/g, "$1") } : null;
}

/**
 * First-run setup, and "run setup again" from Help. Three short steps over the settings that must
 * exist before rules can: which tenant field holds each label, which events the first profile
 * matches, and what to do with the rest. Everything is prefilled from what is stored, so re-running
 * it shows the current values and never resets them. Skipping is always possible: nothing here is
 * required to use the app, and the rest of the app says what is missing instead of failing.
 */
export const Setup = () => {
  const navigate = useNavigate();
  const { registry: saved, isLoading } = useRegistry();
  const save = useSaveRegistry();
  const [draft, setDraft] = useState<RoleRegistry | null>(null);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // How the first profile says which events it matches; undefined = derived from what is stored.
  const [takeMode, setTakeMode] = useState<TakeMode | undefined>(undefined);
  const [roleDraft, setRoleDraft] = useState<string | undefined>(undefined);
  const [valueDraft, setValueDraft] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (draft !== null || saved === null) return;
    if (!needsSetup(saved)) {
      setDraft({
        ...saved,
        defaultProfileName: saved.defaultProfileName ?? "Default",
      });
      return;
    }
    // Nothing usable stored yet: suggest the built-in labels.
    const base = firstRunRegistry();
    setDraft({ ...saved, roles: base.roles });
  }, [saved, draft]);

  const fill = useFillRates(draft?.roles.map((r) => r.field) ?? []);
  const issues = useMemo(() => (draft ? validateRegistry(draft) : []), [draft]);

  const labelRoles = (draft?.roles ?? []).filter(
    (x) => x.enabled && x.cardinality === "single" && x.field.trim() !== "",
  );
  const parsedMatcher = draft ? parseLabelMatcher(draft.routeMatcher) : null;
  const parsedRole = parsedMatcher
    ? labelRoles.find((x) => x.field === parsedMatcher.field)
    : undefined;
  const mode: TakeMode =
    takeMode ??
    (draft?.catchAllProfileId === DEFAULT_PROFILE_ID
      ? "catchall"
      : parsedRole
        ? "label"
        : draft?.routeMatcher === SAFE_DEFAULT_MATCHER && labelRoles.length > 0
          ? "label"
          : "custom");
  const roleOf =
    labelRoles.find((x) => x.role === roleDraft) ?? parsedRole ?? labelRoles[0];
  const value = valueDraft ?? parsedMatcher?.value ?? "";
  const labelMatcher = (field: string, v: string) =>
    `matchesValue(${field}, "${quote(v.trim())}")`;
  const matcherNow = draft?.routeMatcher.trim() ?? "";
  const firstProfileOk =
    (draft?.defaultProfileName ?? "").trim() !== "" &&
    (mode === "catchall" ||
      (mode === "label"
        ? value.trim() !== ""
        : matcherNow !== "" && matcherProblems(matcherNow).length === 0));

  if (isLoading || draft === null) {
    return (
      <Flex flexDirection="column" padding={32}>
        <Paragraph>Loading...</Paragraph>
      </Flex>
    );
  }

  const update = (patch: Partial<RoleRegistry>) =>
    setDraft((d) => (d ? { ...d, ...patch } : d));

  const saveAndNext = async () => {
    if (issues.length > 0) {
      setError(issues[0].message);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await save(draft);
      setStep((s) => s + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const rate = (field: string): string => {
    const f = field.trim();
    if (f === "") return "";
    if (!isProbeableField(f)) return "no live stats for this field";
    if (fill.isLoading) return "checking...";
    const r = fill.rates[f];
    return r === undefined ? "" : `${Math.round(r * 100)}% of recent events`;
  };

  return (
    <Flex
      flexDirection="column"
      padding={24}
      gap={16}
      style={{ maxWidth: 900 }}
    >
      <Flex flexDirection="column" gap={4}>
        <Heading level={3}>Setup</Heading>
        <Text>
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </Text>
      </Flex>

      <StepRow
        n={1}
        title={STEPS[0]}
        status={step > 0 ? { label: "Done", tone: "success" } : undefined}
        open={step === 0}
        onToggle={step > 0 ? () => setStep(0) : undefined}
      >
        <Flex flexDirection="column" gap={12}>
          <Paragraph>
            <Strong>First time here?</Strong> This short setup gets you ready to
            set the severity of your Dynatrace events. You say how severe an
            event is, optionally depending on who owns it, and the app writes
            and maintains the OpenPipeline that applies it. Two things need to
            exist first:
          </Paragraph>
          <Flex flexDirection="column" gap={4}>
            <Text>
              <Strong>1. Labels.</Strong> A label is a way of telling events
              apart, such as Business Unit, Application, Tier or Stage. You
              point each label at the field or tag in your tenant that holds its
              value (for example primary_tags.bu). Rules and exceptions can then
              say &quot;Business Unit = Payments&quot; without knowing where
              that value lives.
            </Text>
            <Text>
              <Strong>2. Your first profile.</Strong> A profile is one set of
              rules together with the events it applies to. You choose which
              events the first one takes (for example a label value) and give it
              a name.
            </Text>
          </Flex>
          <Paragraph>
            <Strong>Nothing here is dangerous.</Strong> Setup only saves
            settings inside this app. No event is touched until you publish the
            pipeline and turn its route on, which you do later on the Pipeline
            screen.
          </Paragraph>
          <Paragraph>
            <Strong>Nothing here is final.</Strong> You can change the labels
            under Settings and edit, add or remove profiles on the Profiles
            screen at any time, including the one you create here if you are not
            happy with it. You can also run this setup again from Help.
          </Paragraph>
          <Flex gap={8}>
            <Button variant="accent" color="primary" onClick={() => setStep(1)}>
              Start
            </Button>
            <Button variant="emphasized" onClick={() => navigate("/help")}>
              Read how it works first
            </Button>
            <Button variant="emphasized" onClick={() => navigate("/rules")}>
              Skip for now
            </Button>
          </Flex>
        </Flex>
      </StepRow>

      <StepRow
        n={2}
        title={STEPS[1]}
        status={step > 1 ? { label: "Done", tone: "success" } : undefined}
        open={step === 1}
        onToggle={step > 1 ? () => setStep(1) : undefined}
      >
        <Flex flexDirection="column" gap={16}>
          <LabelsExplainer />
          <Paragraph>
            These four labels are only suggestions. Rename them, point them at
            the fields your tenant really uses, remove the ones you do not need
            or add your own. Leave a field empty to switch a label off.
          </Paragraph>
          {draft.roles.map((role, i) => (
            <Flex
              key={role.role}
              gap={16}
              alignItems="flex-end"
              flexWrap="wrap"
            >
              <Flex flexDirection="column" gap={2} style={{ width: 200 }}>
                <Paragraph>Label</Paragraph>
                <TextInput
                  value={role.label}
                  placeholder="e.g. Region"
                  onChange={(value) =>
                    update({
                      roles: draft.roles.map((r, j) =>
                        j === i ? { ...r, label: value } : r,
                      ),
                    })
                  }
                />
              </Flex>
              <Flex flexDirection="column" gap={2} style={{ minWidth: 260 }}>
                <Paragraph>Field or tag</Paragraph>
                <TextInput
                  value={role.field}
                  placeholder="primary_tags.bu"
                  onChange={(value) =>
                    update({
                      roles: draft.roles.map((r, j) =>
                        j === i
                          ? {
                              ...r,
                              field: value,
                              enabled: value.trim() !== "",
                            }
                          : r,
                      ),
                    })
                  }
                />
              </Flex>
              <Text>{rate(role.field)}</Text>
              <Button
                variant="emphasized"
                onClick={() =>
                  update({ roles: draft.roles.filter((_, j) => j !== i) })
                }
              >
                Remove
              </Button>
            </Flex>
          ))}
          <Flex>
            <Button
              variant="emphasized"
              onClick={() =>
                update({ roles: [...draft.roles, newCustomRole(draft.roles)] })
              }
            >
              + Add label
            </Button>
          </Flex>
          {error && <Paragraph>{error}</Paragraph>}
          <Flex gap={8}>
            <Button variant="emphasized" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button
              variant="accent"
              color="primary"
              disabled={saving}
              onClick={() => void saveAndNext()}
            >
              {saving ? "Saving..." : "Save and continue"}
            </Button>
            <Button variant="emphasized" onClick={() => navigate("/rules")}>
              Skip for now
            </Button>
          </Flex>
        </Flex>
      </StepRow>

      <StepRow
        n={3}
        title={STEPS[2]}
        status={step > 2 ? { label: "Done", tone: "success" } : undefined}
        open={step === 2}
        onToggle={step > 2 ? () => setStep(2) : undefined}
      >
        <Flex flexDirection="column" gap={20}>
          <Paragraph>
            A profile is a pipeline and a route with its own rules. Start with
            one; add more later for a team that needs its own severities.
            Nothing reaches an event until you publish it and turn its route on.
          </Paragraph>
          <Flex flexDirection="column" gap={2} style={{ maxWidth: 420 }}>
            <Paragraph>Name</Paragraph>
            <TextInput
              value={draft.defaultProfileName ?? ""}
              placeholder="For example Payments"
              onChange={(value) => update({ defaultProfileName: value })}
            />
          </Flex>
          <Flex flexDirection="column" gap={2} style={{ maxWidth: 420 }}>
            <Paragraph>Which events does it match?</Paragraph>
            <Select
              value={mode}
              onChange={(v) => {
                if (!v) return;
                setTakeMode(v);
                if (v === "catchall") {
                  update({ catchAllProfileId: DEFAULT_PROFILE_ID });
                } else {
                  // Leaving the catch-all must not leave "every event" behind: the matcher goes back
                  // to the safe opt-in one until a real matcher is chosen.
                  update({
                    catchAllProfileId: undefined,
                    routeMatcher:
                      v === "label" && roleOf && value.trim()
                        ? labelMatcher(roleOf.field, value)
                        : SAFE_DEFAULT_MATCHER,
                  });
                }
              }}
            >
              <Select.Content>
                {labelRoles.length > 0 && (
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
          </Flex>
          {mode === "label" && (
            <Flex gap={12} flexWrap="wrap" alignItems="flex-end">
              <Flex flexDirection="column" gap={2} style={{ minWidth: 200 }}>
                <Paragraph>Label</Paragraph>
                <Select
                  value={roleOf?.role}
                  onChange={(v) => {
                    if (!v) return;
                    setRoleDraft(v);
                    const role = labelRoles.find((x) => x.role === v);
                    if (role && value.trim())
                      update({ routeMatcher: labelMatcher(role.field, value) });
                  }}
                >
                  <Select.Content>
                    {labelRoles.map((x) => (
                      <Select.Option key={x.role} value={x.role}>
                        {x.label}
                      </Select.Option>
                    ))}
                  </Select.Content>
                </Select>
              </Flex>
              <Flex flexDirection="column" gap={2} style={{ minWidth: 220 }}>
                <Paragraph>Value</Paragraph>
                <TextInput
                  value={value}
                  placeholder="For example trading"
                  onChange={(v) => {
                    setValueDraft(v);
                    update({
                      routeMatcher:
                        roleOf && v.trim()
                          ? labelMatcher(roleOf.field, v)
                          : SAFE_DEFAULT_MATCHER,
                    });
                  }}
                />
              </Flex>
            </Flex>
          )}
          {mode === "custom" && (
            <MatcherField
              value={draft.routeMatcher}
              onChange={(routeMatcher) => update({ routeMatcher })}
            />
          )}
          {mode === "catchall" && (
            <Text>
              A catch-all takes whatever other profiles do not, so it is always
              placed after them and a specific profile always wins. There can be
              only one.
            </Text>
          )}
          <Flex flexDirection="column" gap={2} style={{ maxWidth: 420 }}>
            <Paragraph>Events with no rule</Paragraph>
            <Select
              value={draft.defaultSeverity.mode === "leave" ? "leave" : "set"}
              onChange={(v) =>
                v &&
                update({
                  defaultSeverity:
                    v === "leave"
                      ? { mode: "leave" }
                      : {
                          mode: "flag",
                          value: draft.defaultSeverity.value ?? "3",
                        },
                })
              }
            >
              <Select.Content>
                <Select.Option value="leave">
                  Leave their severity as it is (recommended)
                </Select.Option>
                <Select.Option value="set">
                  Give them a severity, and flag them
                </Select.Option>
              </Select.Content>
            </Select>
            {draft.defaultSeverity.mode !== "leave" && (
              <TextInput
                value={draft.defaultSeverity.value ?? ""}
                placeholder="Severity 1-5"
                onChange={(value) =>
                  update({ defaultSeverity: { mode: "flag", value } })
                }
              />
            )}
          </Flex>
          {error && <Paragraph>{error}</Paragraph>}
          <Flex gap={8}>
            <Button variant="emphasized" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button
              variant="accent"
              color="primary"
              disabled={saving || !firstProfileOk}
              onClick={() => void saveAndNext()}
            >
              {saving ? "Saving..." : "Save and finish"}
            </Button>
          </Flex>
        </Flex>
      </StepRow>

      <StepRow
        n={4}
        title={STEPS[3]}
        status={step > 3 ? { label: "Done", tone: "success" } : undefined}
        open={step === 3}
        onToggle={step > 3 ? () => setStep(3) : undefined}
      >
        <Flex flexDirection="column" gap={12}>
          <Paragraph>
            Next, add a rule for the events you care about most. Nothing reaches
            an event until you publish and enable the route. You can change any
            of this later on the Profiles screen (the profile's Edit dialog) and
            in Settings (the labels), and run this setup again from Help.
          </Paragraph>
          <Flex>
            <Button
              variant="accent"
              color="primary"
              onClick={() => navigate("/rules")}
            >
              Go to Rules
            </Button>
          </Flex>
        </Flex>
      </StepRow>
    </Flex>
  );
};
