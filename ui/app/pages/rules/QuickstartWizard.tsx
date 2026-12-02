import React, { useMemo, useState } from "react";
import { getCurrentUserDetails } from "@dynatrace-sdk/app-environment";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Paragraph,
  Strong,
  Text,
  TextEllipsis,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";
import { Select, Switch, TextInput } from "@dynatrace/strato-components/forms";
import { Modal } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";

import { AppTable } from "../../components/AppTable";
import { Notice } from "../../components/Notice";
import { StepRow } from "../../components/StepRow";
import { SeverityBadge, severityText } from "../../components/SeverityBadge";
import {
  buildQuickstartRows,
  quickstartRules,
  type QuickstartChoices,
  type QuickstartRow,
} from "../../lib/rules/quickstart";
import type { DiscoveryRow } from "../../lib/types/discovery";
import type { RoleRegistry } from "../../lib/types/registry";
import type { Rule } from "../../lib/types/rule";

interface Props {
  rules: Rule[];
  registry: RoleRegistry;
  discoveryRows: DiscoveryRow[];
  detectorName: (id: string) => string;
  /** False for a detector that no longer exists or cannot be read. */
  detectorKnown: (id: string) => boolean;
  persist: (next: Rule[]) => Promise<void>;
  onClose: () => void;
}

const SKIP = "__skip__";
const SAME = "same";
const KIND_LABEL = {
  detector: "Detector",
  pattern: "Pattern",
  event: "Event",
} as const;

/**
 * Quickstart for an empty or growing profile: every anomaly detector and event name seen recently
 * in one list, a severity chosen for each, then one confirmed save. Rules it creates are ordinary
 * fixed-severity rules; exceptions and by-value rules are added afterwards in the normal editor.
 * Mounted only while open.
 */
export const QuickstartWizard = ({
  rules,
  registry,
  discoveryRows,
  detectorName,
  detectorKnown,
  persist,
  onClose,
}: Props) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [choices, setChoices] = useState<QuickstartChoices>({});
  const [query, setQuery] = useState("");
  const [includeSystem, setIncludeSystem] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(
    () =>
      buildQuickstartRows(discoveryRows, rules, detectorName, {
        includeSystem,
        detectorKnown,
      }),
    [discoveryRows, rules, detectorName, detectorKnown, includeSystem],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q === ""
      ? rows
      : rows.filter((r) => `${r.label} ${r.example}`.toLowerCase().includes(q));
  }, [rows, query]);

  const email = getCurrentUserDetails().email;
  const result = useMemo(
    () =>
      quickstartRules(
        rows,
        choices,
        rules,
        registry,
        detectorName,
        email,
        new Date(),
      ),
    [rows, choices, rules, registry, detectorName, email],
  );
  const chosen = Object.keys(choices).filter((k) =>
    rows.find((r) => r.key === k && !r.existing),
  ).length;

  const setChoice = (key: string, value: string) =>
    setChoices((c) => {
      const next = { ...c };
      if (value === SKIP) delete next[key];
      else next[key] = value;
      return next;
    });
  const applyToShown = (value: string) =>
    setChoices((c) => {
      const next = { ...c };
      for (const r of shown) {
        if (r.existing) continue;
        if (value === SKIP) delete next[r.key];
        else if (value === SAME && !r.arrived) delete next[r.key];
        else next[r.key] = value;
      }
      return next;
    });

  const create = async () => {
    setSaving(true);
    setError(null);
    try {
      await persist([...rules, ...result.rules]);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const options = (row: QuickstartRow) => (
    <Select.Content>
      <Select.Option value={SKIP}>Skip</Select.Option>
      {row.arrived && (
        <Select.Option value={SAME}>
          Same as it arrives ({severityText(row.arrived)})
        </Select.Option>
      )}
      {["1", "2", "3", "4", "5"].map((s) => (
        <Select.Option key={s} value={s}>
          {severityText(s)}
        </Select.Option>
      ))}
    </Select.Content>
  );

  const columns: DataTableColumnDef<QuickstartRow>[] = useMemo(
    () => [
      {
        id: "target",
        header: "Event or detector",
        accessor: "label",
        minWidth: 360,
        cell: ({ rowData }: { rowData: QuickstartRow }) => (
          <Flex
            flexDirection="column"
            gap={4}
            style={{ minWidth: 0, maxWidth: "100%" }}
            title={
              rowData.names > 1
                ? `Covers ${rowData.names} different names, for example ${rowData.example}`
                : rowData.label
            }
          >
            <TextEllipsis truncationMode="middle">{rowData.label}</TextEllipsis>
            <Flex alignItems="center" gap={6} flexWrap="wrap">
              <Chip color="neutral" size="condensed">
                {KIND_LABEL[rowData.kind]}
              </Chip>
              {rowData.names > 1 && (
                <Text textStyle="small">{rowData.names} names</Text>
              )}
              {rowData.existing && (
                <Chip color="success" size="condensed">
                  Has a rule
                </Chip>
              )}
            </Flex>
          </Flex>
        ),
      },
      {
        id: "events",
        header: "Events",
        accessor: "events",
        alignment: "right" as const,
      },
      {
        id: "arrived",
        header: "Arrives as",
        accessor: (r: QuickstartRow) => r.arrived ?? "",
        cell: ({ rowData }: { rowData: QuickstartRow }) =>
          rowData.arrived ? (
            <SeverityBadge severity={rowData.arrived} />
          ) : (
            <Text>none</Text>
          ),
      },
      {
        id: "severity",
        header: "Severity",
        accessor: (r: QuickstartRow) => choices[r.key] ?? "",
        minWidth: 240,
        cell: ({ rowData }: { rowData: QuickstartRow }) => (
          <Select
            value={choices[rowData.key] ?? SKIP}
            onChange={(v) => v && setChoice(rowData.key, v)}
            disabled={rowData.existing}
          >
            {options(rowData)}
          </Select>
        ),
      },
    ],
    [choices],
  );

  return (
    <Modal
      title="Quickstart: your first rules"
      show
      size="large"
      onDismiss={() => !saving && onClose()}
      footer={
        <Flex alignItems="center" gap={12}>
          {step === 1 ? (
            <Button
              variant="accent"
              color="primary"
              disabled={chosen === 0}
              onClick={() => setStep(2)}
            >
              Review {chosen > 0 ? `(${chosen})` : ""}
            </Button>
          ) : (
            <>
              <Button
                variant="accent"
                color="primary"
                disabled={
                  saving ||
                  result.rules.length === 0 ||
                  result.issues.length > 0
                }
                onClick={() => void create()}
              >
                {saving
                  ? "Creating..."
                  : `Create ${result.rules.length} rule${result.rules.length === 1 ? "" : "s"}`}
              </Button>
              <Button
                variant="default"
                disabled={saving}
                onClick={() => setStep(1)}
              >
                Back
              </Button>
            </>
          )}
          <Button variant="default" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={16}>
        <StepRow
          n={1}
          title="Choose a severity for each"
          status={
            step === 2
              ? { label: `${chosen} chosen`, tone: "success" }
              : undefined
          }
          open={step === 1}
          onToggle={step === 2 ? () => setStep(1) : undefined}
        >
          <Flex flexDirection="column" gap={12}>
            <Paragraph>
              The events and detectors seen in the last 2 hours. Pick a fixed
              severity for the ones you care about; skipped ones are left alone.
              You add exceptions and by-value rules afterwards.
            </Paragraph>
            <Flex gap={12} alignItems="center" flexWrap="wrap">
              <TextInput
                value={query}
                onChange={setQuery}
                placeholder="Filter..."
                aria-label="Filter events and detectors"
              />
              <Flex alignItems="center" gap={8}>
                <Text>Set all shown to</Text>
                <Select
                  value={SKIP}
                  onChange={(v) => v && v !== SKIP && applyToShown(v)}
                >
                  <Select.Content>
                    <Select.Option value={SKIP}>Choose...</Select.Option>
                    <Select.Option value={SAME}>
                      Same as it arrives
                    </Select.Option>
                    {["1", "2", "3", "4", "5"].map((s) => (
                      <Select.Option key={s} value={s}>
                        {severityText(s)}
                      </Select.Option>
                    ))}
                  </Select.Content>
                </Select>
                <Button variant="default" onClick={() => applyToShown(SKIP)}>
                  Clear
                </Button>
              </Flex>
              <Switch value={includeSystem} onChange={setIncludeSystem}>
                Show problem updates and annotations
              </Switch>
              <Text>
                {shown.length} of {rows.length} · {chosen} chosen
              </Text>
            </Flex>
            {rows.length === 0 ? (
              <Notice tone="neutral">
                No events were seen in the last 2 hours, so there is nothing to
                start from. Close this and add a rule by typing the event name.
              </Notice>
            ) : (
              <Flex style={{ maxHeight: 420, overflowY: "auto" }}>
                <AppTable
                  data={shown}
                  columns={columns}
                  rowId={(r: QuickstartRow) => r.key}
                  sortable
                  fullWidth
                />
              </Flex>
            )}
          </Flex>
        </StepRow>

        <StepRow
          n={2}
          title="Review and create"
          open={step === 2}
          onToggle={undefined}
        >
          <Flex flexDirection="column" gap={12}>
            <Paragraph>
              These rules will be added to this profile. Nothing reaches an
              event until you publish the pipeline and turn its route on.
            </Paragraph>
            {result.issues.length > 0 && (
              <Notice tone="warning" title="Fix this before creating">
                {result.issues.slice(0, 5).join(" ")}
              </Notice>
            )}
            <Flex flexDirection="column" gap={6}>
              {result.rules.map((r) => (
                <Flex key={r.rule_id} alignItems="center" gap={12}>
                  <SeverityBadge severity={r.severity} />
                  <Strong>{r.name}</Strong>
                </Flex>
              ))}
            </Flex>
            {error && <Notice tone="critical">{error}</Notice>}
          </Flex>
        </StepRow>
      </Flex>
    </Modal>
  );
};
