import React, { useMemo, useState } from "react";
import { getCurrentUserDetails } from "@dynatrace-sdk/app-environment";
import { useDql } from "@dynatrace-sdk/react-hooks";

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
import { SEVERITY_LEVELS } from "../../lib/severity";
import {
  buildQuickstartRows,
  quickstartRules,
  type QuickstartChoices,
  type QuickstartRow,
} from "../../lib/rules/quickstart";
import {
  QUICKSTART_WINDOWS,
  type DiscoveryRow,
  type QuickstartWindow,
} from "../../lib/types/discovery";
import { buildDiscoveryQuery } from "../../lib/queries/discovery";
import type { RoleColumnDef } from "../../lib/queries/discoveryColumns";
import { quickstartScope } from "../../lib/rules/quickstartScope";
import {
  useProfileId,
  useSharedRegistry,
} from "../../lib/config/ProfileContext";
import type { RoleRegistry } from "../../lib/types/registry";
import type { Rule } from "../../lib/types/rule";
import { useSaveHandler } from "./shared";

interface Props {
  rules: Rule[];
  registry: RoleRegistry;
  /** The discovery columns for this registry, as `useDiscovery` computed them. */
  columns: RoleColumnDef[];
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
  columns: discoveryCols,
  detectorName,
  detectorKnown,
  persist,
  onClose,
}: Props) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [choices, setChoices] = useState<QuickstartChoices>({});
  const [query, setQuery] = useState("");
  const [includeSystem, setIncludeSystem] = useState(false);
  const { saveState, saveError: error, run: save } = useSaveHandler(persist);
  const saving = saveState === "saving";

  // The events this profile would take, read only when the user selects Run: the scan grows with
  // the period and the matcher does not reduce it (about 100 GB for 30 days on a large tenant).
  const { registry: shared } = useSharedRegistry();
  const profileId = useProfileId();
  const scope = useMemo(
    () => (shared ? quickstartScope(shared, profileId) : null),
    [shared, profileId],
  );
  const [period, setPeriod] = useState<QuickstartWindow>("7d");
  const [ran, setRan] = useState<{
    query: string;
    period: QuickstartWindow;
  } | null>(null);
  const pendingQuery =
    scope && scope.kind !== "no-matcher"
      ? buildDiscoveryQuery(period, discoveryCols, scope.filter)
      : null;
  const dql = useDql<DiscoveryRow>(
    ran?.query ?? "fetch dt.davis.events | limit 0",
    {
      enabled: ran !== null,
    },
  );
  const discoveryRows = useMemo(
    () => (ran ? (dql.data?.records ?? []) : []),
    [ran, dql.data],
  );
  const scannedBytes = dql.data?.metadata?.grail?.scannedBytes;
  const run = () => {
    if (!pendingQuery) return;
    if (ran?.query === pendingQuery) void dql.refetch();
    else setRan({ query: pendingQuery, period });
  };
  const periodLabel = (w: QuickstartWindow) =>
    (QUICKSTART_WINDOWS.find((o) => o.value === w)?.label ?? w).toLowerCase();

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
    if (await save([...rules, ...result.rules])) onClose();
  };

  const options = (row: QuickstartRow) => (
    <Select.Content>
      <Select.Option value={SKIP}>Skip</Select.Option>
      {row.arrived && (
        <Select.Option value={SAME}>
          Same as it arrives ({severityText(row.arrived)})
        </Select.Option>
      )}
      {SEVERITY_LEVELS.map((s) => (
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
              The events and detectors this profile would have taken. Pick a
              fixed severity for the ones you care about; skipped ones are left
              alone. You add exceptions and by-value rules afterwards.
            </Paragraph>
            <Flex gap={12} alignItems="flex-end" flexWrap="wrap">
              <Flex flexDirection="column" gap={4}>
                <Text textStyle="small">Period</Text>
                <Select
                  value={period}
                  onChange={(v) => v && setPeriod(v)}
                  disabled={dql.isLoading && ran !== null}
                >
                  <Select.Content>
                    {QUICKSTART_WINDOWS.map((o) => (
                      <Select.Option key={o.value} value={o.value}>
                        {o.label}
                      </Select.Option>
                    ))}
                  </Select.Content>
                </Select>
              </Flex>
              <Button
                variant={ran ? "default" : "accent"}
                color="primary"
                disabled={!pendingQuery || (dql.isLoading && ran !== null)}
                onClick={run}
              >
                {dql.isLoading && ran !== null
                  ? "Reading events..."
                  : ran
                    ? "Run again"
                    : "Run"}
              </Button>
            </Flex>
            <Text textStyle="small">
              {scope?.kind === "matcher" &&
                "Events matching this profile's matcher. "}
              {scope?.kind === "everything" && "Every event in the tenant. "}
              {scope?.kind === "catch-all" &&
                "Events no other profile's matcher takes. "}
              More than 7 days can be a lot of events: the query reads every
              event in the period, so it takes longer and uses more of your
              query budget.
            </Text>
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
                    {SEVERITY_LEVELS.map((s) => (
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
                {ran && scannedBytes !== undefined
                  ? ` · ${periodLabel(ran.period)}, ${(scannedBytes / 1e9).toFixed(1)} GB read`
                  : ""}
              </Text>
            </Flex>
            {scope?.kind === "no-matcher" ? (
              <Notice tone="neutral">
                This profile has no matcher yet, so it takes no events. Set one
                on the Profiles tab first.
              </Notice>
            ) : !ran ? (
              <Text>Choose a period and select Run.</Text>
            ) : dql.isError ? (
              <Notice tone="critical" title="Could not read events">
                {dql.error?.message ?? "The query failed."}
              </Notice>
            ) : dql.isLoading ? (
              <Text>Reading events...</Text>
            ) : rows.length === 0 ? (
              <Notice tone="neutral">
                No events for this profile in the {periodLabel(ran.period)}. Try
                a longer period, or close this and add a rule by typing the
                event name.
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
