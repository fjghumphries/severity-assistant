import React, { useMemo, useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Paragraph,
  Strong,
  Text,
  TextEllipsis,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Chip } from "@dynatrace/strato-components/content";
import {
  TextInput,
  ToggleButtonGroup,
} from "@dynatrace/strato-components/forms";
import { HelpTip } from "../../components/HelpTip";
import { Modal } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";

import type { EventCatalogueEntry } from "../../lib/queries/derive";
import { AppTable } from "../../components/AppTable";
import {
  eventNameMatches,
  eventTargetKey,
  MATCH_LABEL,
  MIN_PATTERN_LENGTH,
  targetText,
  type EventNameMatch,
} from "../../lib/rules/eventNameMatch";
import { suggestNamePatterns } from "../../lib/rules/namePatterns";

interface Row extends EventCatalogueEntry {
  /** A rule in this profile already targets this event name. */
  inUse: boolean;
}

const severityLabel = (severities: string[]): string =>
  severities.length === 0
    ? "-"
    : severities.map((s) => (s === "" ? "none" : s)).join(", ");

interface Props {
  show: boolean;
  /** Targets (`eventTargetKey`) already used by a rule, so a duplicate is visible before saving. */
  usedTargets: Set<string>;
  eventCatalogue: EventCatalogueEntry[];
  /** `match` is "startsWith" when a suggested pattern was chosen, else "exact". */
  onPick: (eventName: string, match: EventNameMatch) => void;
  /** The readable name of an anomaly detector, or null when unknown. */
  detectorLabel?: (id: string) => string | null;
  /** Switch the rule to match on this anomaly detector instead of the name. */
  onUseDetector?: (id: string) => void;
  onDismiss: () => void;
}

/**
 * Browse the event names seen in the discovery window as a table. A chip list stops working once
 * there are many events or their names share a long prefix, so this shows the full name, how often
 * it occurred, the severity it carries today and whether a rule already targets it -- enough to
 * tell near-identical names apart without leaving the editor.
 */
export const EventPickerModal = ({
  show,
  usedTargets,
  eventCatalogue,
  onPick,
  detectorLabel,
  onUseDetector,
  onDismiss,
}: Props) => {
  const [search, setSearch] = useState("");
  const [hideUsed, setHideUsed] = useState(false);

  const rows: Row[] = useMemo(() => {
    const query = search.trim().toLowerCase();
    return eventCatalogue
      .map((e) => ({
        ...e,
        inUse: usedTargets.has(
          eventTargetKey({ event_name: e.eventName, event_name_match: null }),
        ),
      }))
      .filter((e) =>
        query === "" ? true : e.eventName.toLowerCase().includes(query),
      )
      .filter((e) => !(hideUsed && e.inUse));
  }, [eventCatalogue, usedTargets, search, hideUsed]);

  const patterns = useMemo(
    () => suggestNamePatterns(eventCatalogue),
    [eventCatalogue],
  );

  const columns: DataTableColumnDef<Row>[] = useMemo(
    () => [
      {
        id: "eventName",
        header: "Event name",
        accessor: "eventName",
        minWidth: 320,
        cell: ({ rowData }: { rowData: Row }) => (
          <TextEllipsis truncationMode="end" title={rowData.eventName}>
            {rowData.eventName}
          </TextEllipsis>
        ),
      },
      {
        id: "count",
        header: "Occurrences",
        accessor: "count",
        columnType: "meterbar",
        config: { max: "data-max" },
      },
      {
        id: "severities",
        header: "Severity today",
        accessor: (row: Row) => severityLabel(row.severities),
      },
      {
        id: "inUse",
        header: "Rule exists",
        accessor: (row: Row) => (row.inUse ? "yes" : "no"),
        cell: ({ rowData }: { rowData: Row }) =>
          rowData.inUse ? (
            <Chip color="warning" size="condensed">
              Already targeted
            </Chip>
          ) : (
            <Text>-</Text>
          ),
      },
      {
        id: "pick",
        header: "",
        accessor: (row: Row) => row.eventName,
        cell: ({ rowData }: { rowData: Row }) => (
          <Button
            variant="accent"
            color="primary"
            onClick={() => onPick(rowData.eventName, "exact")}
          >
            Use
          </Button>
        ),
      },
    ],
    [onPick],
  );

  return (
    <Modal
      title="Choose an event"
      show={show}
      size="large"
      onDismiss={onDismiss}
      footer={
        <Button variant="emphasized" onClick={onDismiss}>
          Cancel
        </Button>
      }
    >
      <Flex flexDirection="column" gap={12}>
        <Text>
          Event names seen in the last 2 hours. &quot;Already targeted&quot;
          means another rule in this profile already uses that name: two rules
          cannot target the same event.
        </Text>
        {patterns.length > 0 && (
          <Flex flexDirection="column" gap={8}>
            <Strong>Names that follow a pattern</Strong>
            <Text>
              Many events share the same wording and differ only in a part such
              as the host. One &quot;starts with&quot; rule covers all of them,
              so you do not need one rule per host.
            </Text>
            {patterns.map((p) => {
              const inUse = usedTargets.has(
                eventTargetKey({
                  event_name: p.prefix,
                  event_name_match: "startsWith",
                }),
              );
              return (
                <Flex
                  key={p.prefix}
                  alignItems="center"
                  gap={12}
                  flexWrap="wrap"
                >
                  <Flex flexDirection="column" style={{ flex: "1 1 360px" }}>
                    <Text>
                      <Strong>{targetText("startsWith", p.prefix)}</Strong>
                    </Text>
                    <Text textStyle="small">
                      {p.names} different names, {p.occurrences} events, for
                      example &quot;{p.examples[0]}&quot;
                    </Text>
                    {p.detectorId !== null && onUseDetector && (
                      <Text textStyle="small">
                        All from the anomaly detector{" "}
                        <Strong>
                          {detectorLabel?.(p.detectorId) ?? "(unnamed)"}
                        </Strong>
                        : matching on the detector covers every host and does
                        not depend on the wording.
                      </Text>
                    )}
                  </Flex>
                  {inUse ? (
                    <Chip color="warning" size="condensed">
                      Already targeted
                    </Chip>
                  ) : null}
                  {p.detectorId !== null && onUseDetector && (
                    <Button
                      variant="accent"
                      color="primary"
                      onClick={() => onUseDetector(p.detectorId as string)}
                    >
                      Match on the detector
                    </Button>
                  )}
                  <Button
                    variant="default"
                    disabled={inUse}
                    onClick={() => onPick(p.prefix, "startsWith")}
                  >
                    Use as pattern
                  </Button>
                </Flex>
              );
            })}
          </Flex>
        )}
        <Flex gap={12} alignItems="center" flexWrap="wrap">
          <TextInput
            value={search}
            placeholder="Search event names"
            onChange={setSearch}
          />
          <Button variant="emphasized" onClick={() => setHideUsed(!hideUsed)}>
            {hideUsed ? "Show all" : "Hide already targeted"}
          </Button>
          <Text>
            {rows.length} of {eventCatalogue.length}
          </Text>
        </Flex>
        {rows.length === 0 ? (
          <Paragraph>
            {eventCatalogue.length === 0
              ? "No events seen in the last 2 hours. Close this and type the exact event name."
              : "Nothing matches that search."}
          </Paragraph>
        ) : (
          <Flex style={{ maxHeight: 420, overflowY: "auto" }}>
            <AppTable data={rows} columns={columns} sortable fullWidth />
          </Flex>
        )}
      </Flex>
    </Modal>
  );
};

/** The event-name field: free text plus the table picker, and a warning when the typed name is
 * not one the tenant has actually produced (a silent never-matches otherwise). */
export const EventNameField = ({
  eventName,
  setEventName,
  match,
  setMatch,
  placeholder,
  usedTargets,
  eventCatalogue,
  detectorLabel,
  onUseDetector,
}: {
  eventName: string;
  setEventName: (v: string) => void;
  match: EventNameMatch;
  setMatch: (m: EventNameMatch) => void;
  placeholder: string;
  usedTargets: Set<string>;
  eventCatalogue: EventCatalogueEntry[];
  detectorLabel?: (id: string) => string | null;
  onUseDetector?: (id: string) => void;
}) => {
  const [browsing, setBrowsing] = useState(false);
  const typed = eventName.trim();
  const isPattern = match !== "exact";
  const known = useMemo(
    () => eventCatalogue.some((e) => e.eventName === typed),
    [eventCatalogue, typed],
  );
  // For a pattern: which of the names seen in the window it would match.
  const matched = useMemo(
    () =>
      isPattern && typed.length >= MIN_PATTERN_LENGTH
        ? eventCatalogue.filter((e) =>
            eventNameMatches(match, typed, e.eventName),
          )
        : [],
    [eventCatalogue, isPattern, match, typed],
  );

  // The one detector every matched event name came from, if there is exactly one.
  const sharedDetector = useMemo(() => {
    if (matched.length === 0) return null;
    if (matched.some((e) => (e.detectorIds ?? []).length === 0)) return null;
    const ids = new Set(matched.flatMap((e) => e.detectorIds ?? []));
    return ids.size === 1 ? [...ids][0] : null;
  }, [matched]);

  return (
    <Flex flexDirection="column" gap={4}>
      <Flex alignItems="center" gap={12} flexWrap="wrap">
        <Paragraph>Event name</Paragraph>
        <ToggleButtonGroup
          value={match}
          onChange={(v) => v && setMatch(v as EventNameMatch)}
        >
          {(["exact", "startsWith", "contains"] as EventNameMatch[]).map(
            (m) => (
              <ToggleButtonGroup.Item key={m} value={m}>
                {MATCH_LABEL[m]}
              </ToggleButtonGroup.Item>
            ),
          )}
        </ToggleButtonGroup>
        <HelpTip>
          Use &quot;Starts with&quot; or &quot;Contains&quot; when the name has
          a part that changes, such as a host (&quot;CPU Custom Alert detected
          on tomcat-frontend01&quot;): one rule then covers every host. A
          pattern ignores upper and lower case; an exact name does not. If the
          events come from an anomaly detector, matching on the detector is
          usually better still.
        </HelpTip>
      </Flex>
      <Flex gap={8} alignItems="center" flexWrap="wrap">
        <Flex style={{ flex: "0 1 520px", minWidth: 260 }}>
          <TextInput
            value={eventName}
            onChange={setEventName}
            placeholder={
              isPattern
                ? match === "startsWith"
                  ? "The text the name starts with, e.g. CPU Custom Alert detected on "
                  : "Text the name contains, e.g. tomcat-frontend"
                : placeholder
            }
          />
        </Flex>
        <Button
          variant="accent"
          color="primary"
          onClick={() => setBrowsing(true)}
        >
          Browse events ({eventCatalogue.length})
        </Button>
      </Flex>
      {!isPattern && typed !== "" && !known && eventCatalogue.length > 0 && (
        <Text>
          <Strong>No event with this exact name</Strong> occurred in the last 2
          hours. It still saves, but check the spelling: a name that never
          occurs silently matches nothing.
        </Text>
      )}
      {isPattern && typed !== "" && typed.length < MIN_PATTERN_LENGTH && (
        <Text>
          <Strong>Too short.</Strong> A pattern needs at least{" "}
          {MIN_PATTERN_LENGTH} characters, or it would match almost every event.
        </Text>
      )}
      {isPattern &&
        typed.length >= MIN_PATTERN_LENGTH &&
        eventCatalogue.length > 0 &&
        (matched.length === 0 ? (
          <Text>
            <Strong>No event seen in the last 2 hours matches this.</Strong> It
            still saves, but check the text.
          </Text>
        ) : (
          <Text>
            Matches {matched.length} of {eventCatalogue.length} event names seen
            in the last 2 hours ({matched.reduce((n, e) => n + e.count, 0)}{" "}
            events), for example &quot;{matched[0].eventName}&quot;.
          </Text>
        ))}
      {sharedDetector !== null && onUseDetector && (
        <Flex alignItems="center" gap={8} flexWrap="wrap">
          <Text>
            These events all come from the anomaly detector{" "}
            <Strong>{detectorLabel?.(sharedDetector) ?? "(unnamed)"}</Strong>.
            Matching on the detector is more robust than matching the wording.
          </Text>
          <Button
            variant="default"
            onClick={() => onUseDetector(sharedDetector)}
          >
            Match on the detector
          </Button>
        </Flex>
      )}
      <EventPickerModal
        show={browsing}
        usedTargets={usedTargets}
        eventCatalogue={eventCatalogue}
        onPick={(name, pickedMatch) => {
          setEventName(name);
          setMatch(pickedMatch);
          setBrowsing(false);
        }}
        detectorLabel={detectorLabel}
        onUseDetector={
          onUseDetector
            ? (id) => {
                onUseDetector(id);
                setBrowsing(false);
              }
            : undefined
        }
        onDismiss={() => setBrowsing(false)}
      />
    </Flex>
  );
};
