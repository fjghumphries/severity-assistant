import React, { useMemo, useState } from "react";

import { Container, Flex, Surface } from "@dynatrace/strato-components/layouts";
import {
  Heading,
  Paragraph,
  Strong,
  Text,
  TextEllipsis,
} from "@dynatrace/strato-components/typography";
import {
  Select,
  TextInput,
  ToggleButtonGroup,
} from "@dynatrace/strato-components/forms";
import Colors from "@dynatrace/strato-design-tokens/colors";

import { explain } from "../../lib/explain/explain";
import {
  explainRecentEvents,
  type RecentOutcome,
} from "../../lib/explain/recent";
import { AppTable } from "../../components/AppTable";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { labelValueOptions } from "../../lib/explain/values";
import type { DiscoveryRow } from "../../lib/types/discovery";
import type { EventCatalogueEntry } from "../../lib/queries/derive";
import type { AnomalyDetectorOption } from "../../lib/queries/useAnomalyDetectors";
import type { RoleRegistry } from "../../lib/types/registry";
import type { Rule } from "../../lib/types/rule";
import { HelpTip } from "../../components/HelpTip";
import { SeverityBadge, severityText } from "../../components/SeverityBadge";
import { usableRoles } from "./shared";

interface Props {
  rules: Rule[];
  registry: RoleRegistry;
  eventCatalogue: EventCatalogueEntry[];
  discoveryRows: DiscoveryRow[];
  detectors: AnomalyDetectorOption[];
}

const NO_PICK = "__none__";
const OTHER = "__other__";
const NOT_SET = "__notset__";

/**
 * "Explain an event", inline on the Rules screen: pick an event or detector and type the label values it carries; the app
 * says which rule wins, which others matched or missed and why. A way to check behaviour without
 * reading the pipeline. Pure evaluation lives in `lib/explain`.
 */
const ManualExplain = ({
  rules,
  registry,
  eventCatalogue,
  discoveryRows,
  detectors,
}: Props) => {
  const roles = usableRoles(registry);
  const [mode, setMode] = useState<"event" | "detector">("event");
  const [eventName, setEventName] = useState("");
  const [detectorId, setDetectorId] = useState<string | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});

  const valueOptions = useMemo(
    () =>
      labelValueOptions(
        discoveryRows,
        rules,
        registry,
        roles.map((r) => r.role),
        mode === "event" && eventName !== "" ? eventName : null,
      ),
    [discoveryRows, rules, registry, roles, mode, eventName],
  );
  // Labels the user chose to type a value for, instead of picking one.
  const [typing, setTyping] = useState<Record<string, boolean>>({});

  const ready = mode === "event" ? eventName !== "" : detectorId !== null;
  const result = useMemo(
    () =>
      ready
        ? explain(rules, registry, {
            eventName: mode === "event" ? eventName : "",
            detectorId: mode === "detector" ? detectorId : null,
            labels,
          })
        : null,
    [ready, rules, registry, mode, eventName, detectorId, labels],
  );

  return (
    <Flex flexDirection="column" gap={12}>
      <Flex gap={24} flexWrap="wrap" alignItems="flex-start">
        <Flex
          flexDirection="column"
          gap={16}
          style={{ flex: "2 1 520px", minWidth: 0 }}
        >
          <Flex gap={12} flexWrap="wrap" alignItems="flex-end">
            <ToggleButtonGroup
              value={mode}
              onChange={(v) => v && setMode(v as "event" | "detector")}
            >
              <ToggleButtonGroup.Item value="event">
                Event name
              </ToggleButtonGroup.Item>
              <ToggleButtonGroup.Item value="detector">
                Anomaly detector
              </ToggleButtonGroup.Item>
            </ToggleButtonGroup>
            {mode === "event" ? (
              <Flex gap={8} alignItems="flex-end" style={{ flex: "1 1 320px" }}>
                <TextInput
                  value={eventName}
                  onChange={setEventName}
                  placeholder="Event name (exact), e.g. CPU saturation"
                  aria-label="Event name (exact)"
                />
                {eventCatalogue.length > 0 && (
                  <Select
                    value={NO_PICK}
                    onChange={(v) => v && v !== NO_PICK && setEventName(v)}
                  >
                    <Select.Content>
                      <Select.Option value={NO_PICK}>
                        Browse recent
                      </Select.Option>
                      {eventCatalogue.slice(0, 50).map((e) => (
                        <Select.Option key={e.eventName} value={e.eventName}>
                          {e.eventName}
                        </Select.Option>
                      ))}
                    </Select.Content>
                  </Select>
                )}
              </Flex>
            ) : (
              <Flex
                flexDirection="column"
                gap={2}
                style={{ flex: "1 1 320px" }}
              >
                <Select
                  value={detectorId ?? NO_PICK}
                  onChange={(v) => setDetectorId(v && v !== NO_PICK ? v : null)}
                >
                  <Select.Content>
                    <Select.Option value={NO_PICK}>
                      Choose a detector
                    </Select.Option>
                    {detectors.map((d) => (
                      <Select.Option key={d.objectId} value={d.objectId}>
                        {d.name}
                      </Select.Option>
                    ))}
                  </Select.Content>
                </Select>
              </Flex>
            )}
          </Flex>

          {roles.length === 0 ? (
            <Paragraph>
              No labels are set up yet, so only rules can apply.
            </Paragraph>
          ) : (
            <Flex gap={16} flexWrap="wrap">
              {roles.map((r) => (
                <Flex
                  key={r.role}
                  flexDirection="column"
                  gap={2}
                  style={{ minWidth: 180 }}
                >
                  <Paragraph>{r.label}</Paragraph>
                  {(() => {
                    const opts = valueOptions[r.role] ?? [];
                    const current = labels[r.role] ?? "";
                    const known = opts.some((o) => o.value === current);
                    const showText =
                      typing[r.role] ||
                      opts.length === 0 ||
                      (current !== "" && !known);
                    const selectValue = showText
                      ? OTHER
                      : current === ""
                        ? NOT_SET
                        : current;
                    return (
                      <>
                        {opts.length > 0 && (
                          <Select
                            value={selectValue}
                            onChange={(v) => {
                              if (!v) return;
                              if (v === OTHER) {
                                setTyping((p) => ({ ...p, [r.role]: true }));
                                return;
                              }
                              setTyping((p) => ({ ...p, [r.role]: false }));
                              setLabels((p) => ({
                                ...p,
                                [r.role]: v === NOT_SET ? "" : v,
                              }));
                            }}
                          >
                            <Select.Content>
                              <Select.Option value={NOT_SET}>
                                (not set)
                              </Select.Option>
                              {opts.map((o) => (
                                <Select.Option key={o.value} value={o.value}>
                                  {o.count > 0
                                    ? `${o.value} (${o.count})`
                                    : `${o.value} (used by a rule)`}
                                </Select.Option>
                              ))}
                              <Select.Option value={OTHER}>
                                Other (type a value)...
                              </Select.Option>
                            </Select.Content>
                          </Select>
                        )}
                        {showText && (
                          <TextInput
                            value={current}
                            onChange={(v) =>
                              setLabels((p) => ({ ...p, [r.role]: v }))
                            }
                            placeholder="(not set)"
                          />
                        )}
                      </>
                    );
                  })()}
                </Flex>
              ))}
            </Flex>
          )}
        </Flex>

        <Surface
          padding={16}
          style={{
            flex: "1 1 340px",
            minWidth: 0,
            borderLeft: `4px solid ${Colors.Border.Primary.Default}`,
          }}
        >
          {result ? (
            <Flex flexDirection="column" gap={12}>
              {result.severity !== null && (
                <Flex alignItems="center" gap={8}>
                  <Strong>Result</Strong>
                  <SeverityBadge severity={result.severity} />
                </Flex>
              )}
              <Heading level={5}>{result.summary}</Heading>
              {result.default && (
                <Paragraph>
                  Rule: &quot;{result.default.rule.name}&quot; gives{" "}
                  {severityText(result.default.rule.severity)}.
                </Paragraph>
              )}
              {result.exceptions.length > 0 && (
                <Flex flexDirection="column" gap={4}>
                  <Strong>
                    Exceptions for this event (last match wins, in this order)
                  </Strong>
                  {result.exceptions.map((l) => (
                    <Paragraph key={l.rule.rule_id}>
                      {l.matches ? "✔" : "✘"} &quot;{l.rule.name}&quot;
                      (severity {l.rule.severity}):{" "}
                      {l.matches ? "matches, " : "does not match, "}
                      {l.reason}
                      {result.winner?.rule_id === l.rule.rule_id
                        ? ". This one wins"
                        : ""}
                    </Paragraph>
                  ))}
                </Flex>
              )}
              {result.undecided.length > 0 && (
                <Text textStyle="small">
                  {result.undecided.length === 1
                    ? "A by-value rule also applies"
                    : `${result.undecided.length} by-value rules also apply`}
                  : they read a number from the event text, which is not checked
                  here, so the real severity may differ.
                </Text>
              )}
            </Flex>
          ) : (
            <Paragraph>
              Choose an event or detector to see which rule decides its
              severity.
            </Paragraph>
          )}
        </Surface>
      </Flex>
    </Flex>
  );
};

const severityOf = (s: string | null) =>
  s === null ? <Text>unchanged</Text> : <SeverityBadge severity={s} />;

/**
 * "Explain an event": the events the tenant produced recently, each with the severity the current
 * rules would give it and what decides it, so there is nothing to build by hand. For an event that
 * has not occurred yet, "Describe an event yourself" opens the form (`ManualExplain`).
 */
export const ExplainPanel = (props: Props) => {
  const { rules, registry, discoveryRows, detectors } = props;
  const [query, setQuery] = useState("");
  const [manual, setManual] = useState(false);

  const outcomes = useMemo(
    () => explainRecentEvents(discoveryRows, rules, registry, 200),
    [discoveryRows, rules, registry],
  );
  const detectorName = useMemo(() => {
    const m = new Map(detectors.map((d) => [d.objectId, d.name]));
    return (id: string) => m.get(id) ?? null;
  }, [detectors]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q === ""
      ? outcomes
      : outcomes.filter((o) =>
          [
            o.eventName,
            o.labels,
            o.detectorId ? (detectorName(o.detectorId) ?? "") : "",
            o.why,
          ]
            .join(" ")
            .toLowerCase()
            .includes(q),
        );
  }, [outcomes, query, detectorName]);

  const columns: DataTableColumnDef<RecentOutcome>[] = useMemo(
    () => [
      {
        id: "event",
        header: "Event",
        accessor: "eventName",
        minWidth: 360,
        cell: ({ rowData }: { rowData: RecentOutcome }) => (
          <Flex flexDirection="column" gap={2} style={{ minWidth: 0 }}>
            <TextEllipsis truncationMode="end" title={rowData.eventName}>
              {rowData.eventName}
            </TextEllipsis>
            {(rowData.detectorId || rowData.labels) && (
              <Flex alignItems="center" gap={6} flexWrap="wrap">
                {rowData.detectorId && (
                  <Chip color="neutral" size="condensed">
                    {detectorName(rowData.detectorId) ?? "Detector"}
                  </Chip>
                )}
                {rowData.labels && (
                  <Text textStyle="small">{rowData.labels}</Text>
                )}
              </Flex>
            )}
          </Flex>
        ),
      },
      {
        id: "arrived",
        header: "Arrives as",
        accessor: (r: RecentOutcome) => r.arrived ?? "",
        cell: ({ rowData }: { rowData: RecentOutcome }) =>
          rowData.arrived ? (
            <SeverityBadge severity={rowData.arrived} />
          ) : (
            <Text>none</Text>
          ),
      },
      {
        id: "gets",
        header: "Gets",
        accessor: (r: RecentOutcome) => r.severity ?? "",
        cell: ({ rowData }: { rowData: RecentOutcome }) =>
          rowData.byValue && rowData.severity === null ? (
            <Chip color="primary" size="condensed">
              By value
            </Chip>
          ) : (
            severityOf(rowData.severity)
          ),
      },
      { id: "why", header: "Decided by", accessor: "why" },
      {
        id: "count",
        header: "Events",
        accessor: "count",
        alignment: "right" as const,
      },
    ],
    [detectorName],
  );

  return (
    <Container padding={16}>
      <Flex flexDirection="column" gap={12}>
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <Heading level={4}>Explain an event</Heading>
          <HelpTip>
            The events seen in the last 2 hours, and the severity your current
            rules would give each one. &quot;By value&quot; means a rule reads a
            number from the event text, which is not checked here. An event that
            has not occurred yet can be described by hand.
          </HelpTip>
          <Flex style={{ marginLeft: "auto" }} gap={8} alignItems="center">
            <TextInput
              value={query}
              onChange={setQuery}
              placeholder="Filter events..."
              aria-label="Filter events"
            />
            <Button variant="default" onClick={() => setManual((m) => !m)}>
              {manual ? "Hide" : "Describe an event yourself"}
            </Button>
          </Flex>
        </Flex>
        {outcomes.length === 0 ? (
          <Text>No events seen in the last 2 hours.</Text>
        ) : (
          <Flex style={{ maxHeight: 280, overflowY: "auto" }}>
            <AppTable
              data={shown}
              columns={columns}
              rowId={(r: RecentOutcome) => r.key}
              sortable
              fullWidth
            />
          </Flex>
        )}
        {manual && <ManualExplain {...props} />}
      </Flex>
    </Container>
  );
};
