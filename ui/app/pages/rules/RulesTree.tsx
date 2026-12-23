import React, { useCallback, useMemo, useRef, useState } from "react";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import {
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Menu } from "@dynatrace/strato-components/navigation";
import { DeleteIcon, DotMenuIcon, PlusIcon } from "@dynatrace/strato-icons";
import { Chip } from "@dynatrace/strato-components/content";
import { Switch, TextInput } from "@dynatrace/strato-components/forms";
import { Modal } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";

import { Intro } from "../../components/HelpTip";
import { Notice } from "../../components/Notice";
import { Prose } from "../../components/Prose";
import { RuleSeverity } from "../../components/SeverityBadge";
import {
  findDuplicateDefaultTargets,
  findDuplicateRules,
  findExceptionOrderConflicts,
} from "../../lib/config/validateRule";
import type { EventCatalogueEntry } from "../../lib/queries/derive";
import type { RoleColumnDef } from "../../lib/queries/discoveryColumns";
import type { AnomalyDetectorOption } from "../../lib/queries/useAnomalyDetectors";
import { removeRule, swapOrder } from "../../lib/rules/candidate";
import {
  filterTree,
  groupRules,
  summarizeTree,
  type RuleTree,
  type TargetGroup,
} from "../../lib/rules/group";
import { roleLabel, type RoleRegistry } from "../../lib/types/registry";
import { getConditions, isException, type Rule } from "../../lib/types/rule";
import {
  detectorIsDisabled,
  detectorStatus,
  indexDetectors,
} from "../../lib/rules/staleDetectors";
import { QuickstartWizard } from "./QuickstartWizard";
import { eventTargetKey, targetText } from "../../lib/rules/eventNameMatch";
import { RuleEditorModal, type EditorRequest } from "./RuleEditorModal";
import { ErrorLine, useSaveHandler } from "./shared";
import { AppTable } from "../../components/AppTable";

interface Props {
  rules: Rule[];
  registry: RoleRegistry;
  detectorName: (id: string) => string;
  eventCatalogue: EventCatalogueEntry[];
  /** The discovery columns for the profile's labels (from `useDiscovery`), reused by the Quickstart's own query. */
  discoveryColumns: RoleColumnDef[];
  detectors: AnomalyDetectorOption[];
  /** False while the detectors load or reading them failed: a detector is then "unknown", not missing. */
  detectorsReadable: boolean;
  persist: (next: Rule[]) => Promise<void>;
}

/** A row in the table: one target (an event or a detector) with its default and its exceptions. */
interface Row {
  key: string;
  group: TargetGroup;
  name: string;
}

/** "Business Unit = bu1, Tier not set" -- an exception's label conditions, in the user's own words. */
function conditionsText(rule: Rule, registry: RoleRegistry): string {
  return getConditions(rule)
    .filter((c) => c.role !== null)
    .map((c) => {
      const label = roleLabel(registry, c.role);
      return c.value ? `${label} = ${c.value}` : `${label} not set`;
    })
    .join(", ");
}

/** What "add an exception / set severity" on a row pre-fills in the editor. */
const targetOf = (g: TargetGroup) =>
  g.kind === "detector"
    ? { detectorId: g.target }
    : { eventName: g.target, eventNameMatch: g.match };

interface ExceptionListProps {
  /** The exceptions to show, in the order they apply; the arrows move within this list. */
  rules: Rule[];
  registry: RoleRegistry;
  onEdit: (rule: Rule) => void;
  onDelete: (rule: Rule) => void;
  onToggle: (rule: Rule) => void;
  onMove: (rule: Rule, neighbour: Rule) => void;
  busy: boolean;
}

/** The exceptions under one target, in precedence order: the last one that matches wins. */
const ExceptionList = ({
  rules,
  registry,
  onEdit,
  onDelete,
  onToggle,
  onMove,
  busy,
}: ExceptionListProps) => {
  if (rules.length === 0)
    return <Text>No exceptions: this rule applies everywhere.</Text>;
  return (
    <Flex flexDirection="column" gap={12}>
      {rules.map((r, i) => (
        <Flex key={r.rule_id} alignItems="center" gap={16} flexWrap="wrap">
          <Flex gap={4} alignItems="center" style={{ minWidth: 112 }}>
            <Text style={{ minWidth: 28 }}>#{i + 1}</Text>
            <Button
              variant="default"
              disabled={busy || i === 0}
              aria-label="Apply earlier"
              onClick={() => onMove(r, rules[i - 1])}
            >
              ▲
            </Button>
            <Button
              variant="default"
              disabled={busy || i === rules.length - 1}
              aria-label="Apply later"
              onClick={() => onMove(r, rules[i + 1])}
            >
              ▼
            </Button>
          </Flex>
          <Text style={{ flex: 1, minWidth: 220 }}>
            {conditionsText(r, registry)}
          </Text>
          <RuleSeverity
            ruleType={r.rule_type}
            severity={r.severity}
            thresholdBounds={r.threshold_bounds}
          />
          <Switch
            value={r.enabled}
            disabled={busy}
            onChange={() => onToggle(r)}
          />
          <Flex gap={8}>
            <Button variant="default" disabled={busy} onClick={() => onEdit(r)}>
              Edit
            </Button>
            <Button
              variant="emphasized"
              color="critical"
              disabled={busy}
              onClick={() => onDelete(r)}
            >
              Delete
            </Button>
          </Flex>
        </Flex>
      ))}
      {rules.length > 1 && (
        <Text>Applied top to bottom; the last one that matches wins.</Text>
      )}
    </Flex>
  );
};

/**
 * Every rule of a profile in one place, arranged by what it is about: one row per event or
 * anomaly detector with its rule and how many exceptions refine it,
 * expanding to those exceptions. Built for a large rule set -- an event's whole story is on one
 * row instead of split across a defaults list and an exceptions list.
 *
 * Everything is edited here: add, edit, delete, switch on or off, and reorder.
 */
export const RulesTree = ({
  rules,
  registry,
  detectorName,
  eventCatalogue,
  discoveryColumns,
  detectors,
  detectorsReadable,
  persist,
}: Props) => {
  const [query, setQuery] = useState("");
  const [issuesOnly, setIssuesOnly] = useState(false);
  // Which rows are open, keyed by the target's stable key rather than by row position, so a save
  // (which re-derives every row) or a deleted/re-sorted row cannot close or shift an open one.
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [editor, setEditorRequest] = useState<EditorRequest | null>(null);
  // A new key per opening, so one opening's choices can never carry into the next.
  const [editorOpening, setEditorOpening] = useState(0);
  const setEditor = useCallback((req: EditorRequest | null) => {
    if (req !== null) setEditorOpening((n) => n + 1);
    setEditorRequest(req);
  }, []);
  const [quickstart, setQuickstart] = useState(false);
  const [deleting, setDeleting] = useState<{
    rule: Rule;
    label: string;
  } | null>(null);
  const { saveState, saveError, run } = useSaveHandler(persist);
  const busy = saveState === "saving";

  const nameOf = useMemo(
    () => (g: Pick<TargetGroup, "kind" | "target" | "match">) =>
      g.kind === "detector"
        ? detectorName(g.target)
        : targetText(g.match ?? "exact", g.target),
    [detectorName],
  );

  const tree: RuleTree = useMemo(
    () => groupRules(rules, nameOf),
    [rules, nameOf],
  );
  const summary = useMemo(() => summarizeTree(tree), [tree]);

  // Problems a list can have that a single rule's own validation cannot see.
  const conflicts = useMemo(
    () => [
      ...findDuplicateDefaultTargets(rules),
      ...findDuplicateRules(rules.filter(isException)),
      ...findExceptionOrderConflicts(rules),
    ],
    [rules],
  );

  const shown: RuleTree = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = filterTree(
      tree,
      query,
      (g) => nameOf(g).toLowerCase().includes(q),
      (r) =>
        r.name.toLowerCase().includes(q) ||
        conditionsText(r, registry).toLowerCase().includes(q),
    );
    return issuesOnly
      ? { groups: base.groups.filter((g) => g.default === null), anyEvent: [] }
      : base;
  }, [tree, query, issuesOnly, nameOf, registry]);

  const rows: Row[] = useMemo(
    () =>
      shown.groups.map((group) => ({
        key: group.key,
        group,
        name: nameOf(group),
      })),
    [shown, nameOf],
  );

  const toggle = (rule: Rule) =>
    void run(
      rules.map((r) =>
        r.rule_id === rule.rule_id ? { ...r, enabled: !r.enabled } : r,
      ),
    );
  // `toggle` closes over the latest rules and save handler; the table columns below are memoised,
  // so they call it through this stable wrapper instead of capturing a stale copy.
  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  const toggleLatest = useCallback((rule: Rule) => toggleRef.current(rule), []);
  const move = (rule: Rule, neighbour: Rule) =>
    void run(swapOrder(rules, rule.rule_id, neighbour.rule_id));
  const confirmDelete = async () => {
    if (!deleting) return;
    if (await run(removeRule(rules, deleting.rule.rule_id))) setDeleting(null);
  };

  const exceptionHandlers = {
    registry,
    busy,
    onEdit: (rule: Rule) => setEditor({ kind: "exception", editing: rule }),
    onDelete: (rule: Rule) =>
      setDeleting({ rule, label: conditionsText(rule, registry) }),
    onToggle: toggle,
    onMove: move,
  };

  // Looked up once per row and cell, so indexed once per detector list.
  const detectorIndex = useMemo(() => indexDetectors(detectors), [detectors]);

  const detectorKnown = useCallback(
    (id: string) =>
      detectorsReadable && detectorStatus(id, detectorIndex, true) === "found",
    [detectorIndex, detectorsReadable],
  );

  const columns: DataTableColumnDef<Row>[] = useMemo(
    () => [
      {
        id: "enabled",
        header: "On",
        accessor: (row: Row) => row.group.default?.enabled ?? false,
        cell: ({ rowData }: { rowData: Row }) =>
          rowData.group.default ? (
            <Switch
              value={rowData.group.default.enabled}
              disabled={busy}
              onChange={() =>
                rowData.group.default && toggleLatest(rowData.group.default)
              }
            />
          ) : (
            <></>
          ),
      },
      {
        id: "name",
        header: "Event or anomaly detector",
        accessor: "name",
        minWidth: 300,
        cell: ({ rowData }: { rowData: Row }) => (
          <Flex alignItems="center" gap={8} flexWrap="wrap">
            <Text>{rowData.name}</Text>
            {rowData.group.kind === "detector" && (
              <Chip color="neutral" size="condensed">
                Detector
              </Chip>
            )}
            {rowData.group.kind === "event" &&
              rowData.group.match !== undefined &&
              rowData.group.match !== "exact" && (
                <span title="Matches every event whose name fits this pattern, ignoring case">
                  <Chip color="primary" size="condensed">
                    Pattern
                  </Chip>
                </span>
              )}
            {rowData.group.kind === "detector" &&
              detectorIsDisabled(
                rowData.group.target,
                detectorIndex,
                detectorsReadable,
              ) && (
                <span title="This detector is switched off, so it raises no events and this rule has nothing to act on. Switch it on in Anomaly detection, or point the rule at one that is on.">
                  <Chip color="warning" size="condensed">
                    Detector off
                  </Chip>
                </span>
              )}
            {rowData.group.kind === "detector" &&
              detectorStatus(
                rowData.group.target,
                detectorIndex,
                detectorsReadable,
              ) === "missing" && (
                <span title="This detector was deleted or re-created under a new id, so this rule matches nothing. Edit it to choose the detector it should use now, or delete it.">
                  <Chip color="critical" size="condensed">
                    Detector not found
                  </Chip>
                </span>
              )}
          </Flex>
        ),
      },
      {
        id: "default",
        header: "Severity",
        accessor: (row: Row) => row.group.default?.severity ?? "",
        cell: ({ rowData }: { rowData: Row }) =>
          rowData.group.default ? (
            <RuleSeverity
              ruleType={rowData.group.default.rule_type}
              severity={rowData.group.default.severity}
              thresholdBounds={rowData.group.default.threshold_bounds}
            />
          ) : (
            <Chip color="warning" size="condensed">
              No rule
            </Chip>
          ),
      },
      {
        id: "exceptions",
        header: "Exceptions",
        accessor: (row: Row) => row.group.exceptions.length,
      },
      {
        id: "actions",
        header: "",
        accessor: (row: Row) => row.key,
        minWidth: 300,
        cell: ({ rowData }: { rowData: Row }) => {
          const def = rowData.group.default;
          return (
            <Flex gap={8} flexWrap="nowrap">
              {def ? (
                <Button
                  variant="default"
                  disabled={busy}
                  onClick={() => setEditor({ kind: "default", editing: def })}
                >
                  Edit
                </Button>
              ) : (
                <Button
                  variant="default"
                  disabled={busy}
                  onClick={() =>
                    setEditor({
                      kind: "default",
                      editing: null,
                      target: targetOf(rowData.group),
                    })
                  }
                >
                  Set severity
                </Button>
              )}
              <Button
                variant="default"
                disabled={busy}
                onClick={() =>
                  setEditor({
                    kind: "exception",
                    editing: null,
                    target: targetOf(rowData.group),
                  })
                }
              >
                <Button.Prefix>
                  <PlusIcon />
                </Button.Prefix>
                Exception
              </Button>
              {def && (
                <Menu>
                  <Menu.Trigger>
                    <Button variant="default" aria-label="More actions">
                      <Button.Prefix>
                        <DotMenuIcon />
                      </Button.Prefix>
                    </Button>
                  </Menu.Trigger>
                  <Menu.Content>
                    <Menu.Item
                      onSelect={() =>
                        setDeleting({ rule: def, label: rowData.name })
                      }
                      disabled={busy}
                    >
                      <Menu.Prefix>
                        <DeleteIcon />
                      </Menu.Prefix>
                      Delete rule
                    </Menu.Item>
                  </Menu.Content>
                </Menu>
              )}
            </Flex>
          );
        },
      },
    ],
    [busy, toggleLatest, setEditor, detectorIndex, detectorsReadable],
  );

  return (
    <Flex flexDirection="column" gap={16}>
      <Flex
        justifyContent="space-between"
        alignItems="center"
        gap={16}
        flexWrap="wrap"
      >
        <Intro
          tip={
            <>
              Each row is one event or anomaly detector. Its{" "}
              <Strong>rule</Strong> applies to every event of that kind,
              wherever it comes from; <Strong>exceptions</Strong> underneath
              override it for the events whose labels match, so one team or
              environment can differ without affecting anyone else.
              <br />
              <br />
              Each event or detector can have <Strong>one</Strong> rule.
              Exceptions apply top to bottom and the last one that matches wins.
              An exception can also leave the event blank and match on labels
              alone.
            </>
          }
        >
          One row per event or detector, with its exceptions underneath.
        </Intro>
        <Flex gap={8}>
          <Button
            variant="accent"
            color="primary"
            disabled={busy}
            onClick={() => setEditor({ kind: "default", editing: null })}
          >
            + Add rule
          </Button>
          <Button
            variant="emphasized"
            color="primary"
            disabled={busy}
            onClick={() => setQuickstart(true)}
          >
            Quickstart...
          </Button>
          <Button
            variant="default"
            disabled={busy}
            onClick={() => setEditor({ kind: "exception", editing: null })}
          >
            + Add exception
          </Button>
        </Flex>
      </Flex>

      <Flex gap={12} alignItems="center" flexWrap="wrap">
        <Flex style={{ flex: 1, minWidth: 260 }}>
          <TextInput
            value={query}
            onChange={setQuery}
            placeholder="Search events, detectors, rule names or label values..."
          />
        </Flex>
        <Text>
          {summary.targets} target{summary.targets === 1 ? "" : "s"},{" "}
          {summary.exceptions} exception
          {summary.exceptions === 1 ? "" : "s"}
        </Text>
        {summary.orphans > 0 && (
          <Button variant="default" onClick={() => setIssuesOnly(!issuesOnly)}>
            {issuesOnly
              ? "Show everything"
              : `${summary.orphans} without a rule`}
          </Button>
        )}
      </Flex>

      {conflicts.length > 0 && (
        <Surface padding={16}>
          <Flex flexDirection="column" gap={4}>
            <Strong>Conflicting rules:</Strong>
            {conflicts.map((issue, i) => (
              <Paragraph key={i}>{issue.message}</Paragraph>
            ))}
          </Flex>
        </Surface>
      )}

      {saveState === "error" && saveError && <ErrorLine message={saveError} />}

      {summary.orphans > 0 && !issuesOnly && (
        <Prose>
          <Strong>{summary.orphans}</Strong> event
          {summary.orphans === 1 ? "" : "s"} or detector
          {summary.orphans === 1 ? "" : "s"} carry exceptions but no rule of
          their own, so those exceptions only apply to the labels they name and
          everything else falls back to the profile&apos;s fallback. Use
          &quot;Set severity&quot; on the row to give one.
        </Prose>
      )}

      {rows.length === 0 && shown.anyEvent.length === 0 ? (
        rules.length === 0 ? (
          <Notice tone="primary" title="No rules yet">
            <Flex flexDirection="column" gap={8} alignItems="flex-start">
              <Text>
                Start with the Quickstart: it lists the events and detectors
                seen recently so you can give each a severity in one go, then
                add exceptions where a team differs. Or add a single rule for
                the event that fires most often.
              </Text>
              <Button
                variant="accent"
                color="primary"
                disabled={busy}
                onClick={() => setQuickstart(true)}
              >
                Quickstart...
              </Button>
            </Flex>
          </Notice>
        ) : (
          <Paragraph>Nothing matches that search.</Paragraph>
        )
      ) : (
        rows.length > 0 && (
          <AppTable
            data={rows}
            columns={columns}
            rowId={(row: Row) => row.key}
            sortable
            fullWidth
          >
            <AppTable.ExpandableRow<Row>
              expandedRows={expandedRows}
              onExpandedRowsChange={setExpandedRows}
              disableExpand={(row: Row) => row.group.exceptions.length === 0}
            >
              {({ row }: { row: Row }) => (
                <AppTable.ExpandableRowWrapper>
                  <ExceptionList
                    rules={row.group.exceptions}
                    {...exceptionHandlers}
                  />
                </AppTable.ExpandableRowWrapper>
              )}
            </AppTable.ExpandableRow>
          </AppTable>
        )
      )}

      {shown.anyEvent.length > 0 && (
        <Flex flexDirection="column" gap={12}>
          <Strong>
            Exceptions that apply to any event ({shown.anyEvent.length})
          </Strong>
          <Text>
            No event is named, so these match on labels alone, across every
            event carrying them.
          </Text>
          <ExceptionList rules={shown.anyEvent} {...exceptionHandlers} />
        </Flex>
      )}

      {quickstart && (
        <QuickstartWizard
          rules={rules}
          registry={registry}
          columns={discoveryColumns}
          detectorName={detectorName}
          detectorKnown={detectorKnown}
          persist={persist}
          onClose={() => setQuickstart(false)}
        />
      )}

      {editor && (
        <RuleEditorModal
          key={editorOpening}
          request={editor}
          rules={rules}
          registry={registry}
          eventCatalogue={eventCatalogue}
          detectors={detectors}
          detectorsReadable={detectorsReadable}
          detectorName={detectorName}
          persist={persist}
          onClose={() => setEditor(null)}
          onSaved={(rule) => {
            // Keep the target's row open after an exception is saved, so the new one is in view.
            const key =
              rule.detector_id !== null
                ? `detector:${rule.detector_id}`
                : rule.event_name !== null
                  ? eventTargetKey(rule)
                  : null;
            if (key !== null && isException(rule))
              setExpandedRows((prev) => ({ ...prev, [key]: true }));
          }}
        />
      )}

      <Modal
        title="Delete this rule?"
        show={deleting !== null}
        size="small"
        onDismiss={() => !busy && setDeleting(null)}
        footer={
          <Flex gap={8}>
            <Button
              variant="accent"
              color="critical"
              disabled={busy}
              onClick={() => void confirmDelete()}
            >
              {busy ? "Deleting..." : "Delete"}
            </Button>
            <Button
              variant="default"
              disabled={busy}
              onClick={() => setDeleting(null)}
            >
              Cancel
            </Button>
          </Flex>
        }
      >
        <Flex flexDirection="column" gap={12}>
          <Text>
            <Strong>{deleting?.label}</Strong>
          </Text>
          <Text>
            {deleting && !isException(deleting.rule)
              ? "Its exceptions stay, with no rule beneath them."
              : "The other exceptions keep their order."}
          </Text>
          <Text>This takes effect on events only once you deploy.</Text>
        </Flex>
      </Modal>
    </Flex>
  );
};
