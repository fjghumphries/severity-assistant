import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Flex, Surface } from "@dynatrace/strato-components/layouts";
import {
  Code,
  Heading,
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { FilterBar } from "@dynatrace/strato-components/filters";
import {
  ProgressBar,
  ProgressCircle,
} from "@dynatrace/strato-components/content";
import { PlusIcon } from "@dynatrace/strato-icons";

import { useProfiles, useSharedRegistry } from "../lib/config/ProfileContext";
import {
  catchAllId,
  DEFAULT_PROFILE_NAME,
  MAX_PROFILES,
} from "../lib/config/profiles";
import { moveProfile, orderedProfileIds } from "../lib/config/profileOrder";
import { describeOverlap } from "../lib/config/matcherOverlap";
import { DuplicateProfileDialog } from "./profiles/DuplicateProfileDialog";
import {
  filterProfiles,
  hasProfileFilters,
  inProfileTab,
  NO_PROFILE_FILTERS,
  profileTabCounts,
  type ProfileTab,
  profileKpis,
  PROFILE_STATUS_LABEL,
  type ProfileFilters,
  type ProfileStatusKey,
} from "../lib/fleet/fleet";
import {
  readStrings,
  readText,
  searchFilterItem,
  selectFilterItem,
} from "../components/fleetFilters";
import { SaveBar } from "../components/SaveBar";
import { validateRegistry } from "../lib/config/validateRegistry";
import type { Profile } from "../lib/types/registry";
import { HelpTip } from "../components/HelpTip";
import { PageHeader } from "../components/PageHeader";
import { useFlowStatus } from "../lib/config/FlowStatus";
import { NewProfileWizard } from "./profiles/NewProfileWizard";
import { AppTable } from "../components/AppTable";
import { KpiCard } from "../components/KpiCard";
import { QuickTabs } from "../components/QuickTabs";
import { isException } from "../lib/types/rule";
import { Notice } from "../components/Notice";
import {
  ApplyOrderDialog,
  useApplyRouteOrder,
} from "./profiles/ApplyOrderDialog";
import { EditProfileDialog } from "./profiles/EditProfileDialog";
import type { FirstFields } from "./profiles/profileRows";
import { RemoveProfileDialog } from "./profiles/RemoveProfileDialog";
import { useProfileActions } from "./profiles/useProfileActions";
import { useProfileColumns } from "./profiles/useProfileColumns";
import { useProfileRows } from "./profiles/useProfileRows";

/** From this many profiles the page warns that the tenant limit is near. */
const NEAR_PROFILE_LIMIT = Math.floor(MAX_PROFILES * 0.9);

/** Choose, create, configure and remove profiles. Every profile, including the first one, is edited here. */
export const Profiles = () => {
  const navigate = useNavigate();
  const { registry, isLoading, isError, error, refetch } = useSharedRegistry();
  const location = useLocation();
  const { profileId, setProfileId } = useProfiles();
  const { refresh: refreshFlowStatus } = useFlowStatus();

  const [draft, setDraft] = useState<Profile[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  // The order of the specific profiles as drafted (full list, catch-all excluded); undefined = unchanged.
  const [orderDraft, setOrderDraft] = useState<string[] | undefined>(undefined);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const applyOrder = useApplyRouteOrder(registry, refreshFlowStatus);

  useEffect(() => {
    if (draft === null && registry) setDraft(registry.profiles ?? []);
  }, [registry, draft]);

  // A navigation state with addProfile (kept for links into this screen) opens the wizard.
  const [wizardOpen, setWizardOpen] = useState(false);
  const addRequest = (location.state as { addProfile?: number } | null)
    ?.addProfile;
  useEffect(() => {
    if (addRequest === undefined) return;
    setWizardOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [addRequest, navigate, location.pathname]);

  const stored = useMemo(() => registry?.profiles ?? [], [registry]);
  // Registry-level choices made in the edit dialog, saved with the profiles. undefined = unchanged.
  const savedCatchAll = catchAllId(registry);
  const [catchAllDraft, setCatchAllDraft] = useState<string | null | undefined>(
    undefined,
  );
  const catchAll = catchAllDraft === undefined ? savedCatchAll : catchAllDraft;
  const savedDefaultName =
    registry?.defaultProfileName?.trim() || DEFAULT_PROFILE_NAME;
  const [defaultNameDraft, setDefaultNameDraft] = useState<string | undefined>(
    undefined,
  );
  const defaultName = defaultNameDraft ?? savedDefaultName;
  // The first profile is the registry's own fields; its matcher, fallback and security context are
  // drafted here like any other profile's and written back to those fields on save.
  const savedFirst: FirstFields | null = registry
    ? {
        routeMatcher: registry.routeMatcher,
        defaultSeverity: registry.defaultSeverity,
        securityContext: registry.securityContext ?? { mode: "none" },
      }
    : null;
  const [firstDraft, setFirstDraft] = useState<FirstFields | undefined>(
    undefined,
  );
  const firstFields = firstDraft ?? savedFirst;
  const clearRegistryDrafts = () => {
    setCatchAllDraft(undefined);
    setDefaultNameDraft(undefined);
    setFirstDraft(undefined);
    setOrderDraft(undefined);
  };
  const savedSpecificOrder = useMemo(
    () => orderedProfileIds(registry).filter((id) => id !== savedCatchAll),
    [registry, savedCatchAll],
  );
  const orderDirty =
    orderDraft !== undefined &&
    JSON.stringify(orderDraft) !== JSON.stringify(savedSpecificOrder);
  const dirty =
    draft !== null &&
    (JSON.stringify(draft) !== JSON.stringify(stored) ||
      orderDirty ||
      (firstDraft !== undefined &&
        JSON.stringify(firstDraft) !== JSON.stringify(savedFirst)) ||
      (catchAllDraft !== undefined && catchAllDraft !== savedCatchAll) ||
      (defaultNameDraft !== undefined &&
        defaultNameDraft.trim() !== savedDefaultName));
  const issues = useMemo(
    () =>
      registry && draft
        ? validateRegistry({
            ...registry,
            ...(firstDraft ?? {}),
            profiles: draft,
          }).filter(
            (i) =>
              i.field.startsWith("profiles.") ||
              // the first profile's own fields
              /^(routeMatcher|defaultSeverity|securityContext|pipelineCustomId)/.test(
                i.field,
              ),
          )
        : [],
    [registry, draft, firstDraft],
  );
  const shownIssues = useMemo(
    () =>
      issues.filter((i) => {
        const owner = /^profiles\.([^.]+)\./.exec(i.field)?.[1];
        return owner === undefined || touched.has(owner);
      }),
    [issues, touched],
  );
  const {
    allRules,
    status,
    pendingProfiles,
    routeStateOf,
    savedMatcherOf,
    rows,
    rowsById,
    orderRegistry,
    overlaps,
    overlapIds,
    routeOrderPlan,
    fleetRows,
  } = useProfileRows({
    registry,
    draft,
    stored,
    profileId,
    catchAll,
    savedCatchAll,
    defaultName,
    firstFields,
    orderDraft,
  });
  const moveRow = useCallback(
    (id: string, delta: -1 | 1) => {
      const next = moveProfile(orderRegistry, id, delta);
      if (next) setOrderDraft(next);
    },
    [orderRegistry],
  );

  const update = (id: string, patch: Partial<Profile>) => {
    setTouched((t) => new Set(t).add(id));
    setDraft((d) =>
      d ? d.map((p) => (p.id === id ? { ...p, ...patch } : p)) : d,
    );
  };

  const [filters, setFilters] = useState<ProfileFilters>(NO_PROFILE_FILTERS);

  const [tab, setTab] = useState<ProfileTab>("all");
  const shownRows = useMemo(
    () =>
      filterProfiles(fleetRows, filters).filter((r) => inProfileTab(r, tab)),
    [fleetRows, filters, tab],
  );
  const tabCounts = useMemo(() => profileTabCounts(fleetRows), [fleetRows]);
  const kpis = useMemo(() => profileKpis(fleetRows), [fleetRows]);
  const ruleTotals = useMemo(() => {
    const all = (allRules ?? []).flatMap((p) => p.rules);
    return {
      rules: all.filter((r) => !isException(r)).length,
      exceptions: all.filter((r) => isException(r)).length,
    };
  }, [allRules]);

  const columns = useProfileColumns({
    registry,
    profileCount: rows.length,
    orderRegistry,
    moveRow,
    overlapIds,
    pipelines: status.pipelines,
    savedMatcherOf,
    routeStateOf,
    savedCatchAll,
    pendingProfiles,
    refreshFlowStatus,
    setProfileId,
    onEdit: setEditing,
    onDuplicate: setDuplicating,
    onRemove: setRemoving,
  });

  const actions = useProfileActions({
    registry,
    stored,
    draft,
    setDraft,
    savedCatchAll,
    profileId,
    setProfileId,
    refetch,
    refreshFlowStatus,
    drafts: {
      catchAll: catchAllDraft,
      defaultName: defaultNameDraft,
      first: firstDraft,
      order: orderDraft,
    },
    clearRegistryDrafts,
    onRemoved: () => setRemoving(null),
  });

  if (isLoading || draft === null || !registry) {
    return (
      <Flex flexDirection="column" padding={24} gap={16}>
        <Heading level={2}>Profiles</Heading>
        {isError ? (
          <Notice tone="critical">{error ?? "Could not load settings."}</Notice>
        ) : (
          <Flex alignItems="center" gap={8}>
            <ProgressCircle />
            <Paragraph>Loading profiles...</Paragraph>
          </Flex>
        )}
      </Flex>
    );
  }
  const rowFor = (id: string | null) =>
    id === null ? null : (rowsById.get(id) ?? null);
  const editingProfile = draft.find((p) => p.id === editing) ?? null;
  const removingProfile = rowFor(removing);
  const editingRow = rowFor(editing);
  const duplicatingRow = rowFor(duplicating);

  return (
    <Flex flexDirection="column" padding={24} gap={16}>
      <PageHeader
        title="Profiles"
        subtitle={
          <>
            Each profile is its own pipeline, route and rule set.{" "}
            <HelpTip label="What is a profile?">
              A profile is one independent severity setup: its own rules, its
              own pipeline, and its own route into that pipeline. Its route
              matcher decides which events it takes.
              <br />
              <br />
              <Strong>Default</Strong> is the profile every install starts with,
              and where setup puts your labels and first rules. A new install
              starts it with a narrow matcher that takes only events opted in
              with sa.optin = true, so nothing is touched until you choose;
              taking every event is possible but asks you to confirm, because
              other routes then stop receiving events. Add a profile when one
              team wants its own severities while everyone else keeps the
              current behaviour: give it a narrow matcher such as{" "}
              <Code>matchesValue(primary_tags.bu, &quot;bu1&quot;)</Code> and
              only those events go through it.
              <br />
              <br />
              Routing is first match wins, so a profile only receives events
              that no enabled route above it already took. Labels are shared by
              every profile; rules, matcher, fallback severity and security
              context are not.
            </HelpTip>
          </>
        }
      />

      {rows.length >= NEAR_PROFILE_LIMIT && (
        <Notice
          tone="warning"
          title={`You are close to the limit of ${MAX_PROFILES} profiles`}
        >
          You have {rows.length} of {MAX_PROFILES}.{" "}
          {rows.length >= MAX_PROFILES
            ? "New profiles are switched off until you remove one."
            : "Every profile is its own pipeline and route, so remove profiles you no longer use, or fold near-identical ones into one profile with exceptions."}
        </Notice>
      )}

      <Flex justifyContent="flex-end" alignItems="center" gap={12}>
        <div style={{ width: 320 }}>
          <ProgressBar
            value={Math.min(rows.length, MAX_PROFILES)}
            min={0}
            max={MAX_PROFILES}
            color={
              rows.length >= MAX_PROFILES
                ? "critical"
                : rows.length >= NEAR_PROFILE_LIMIT
                  ? "warning"
                  : "primary"
            }
            aria-label={`${rows.length} of ${MAX_PROFILES} profiles`}
            aria-valuetext={`${rows.length} of ${MAX_PROFILES} profiles`}
          >
            <ProgressBar.Label>Profiles used</ProgressBar.Label>
            <ProgressBar.Value>
              {rows.length} of {MAX_PROFILES}
            </ProgressBar.Value>
          </ProgressBar>
        </div>
        <Button
          variant="accent"
          color="primary"
          disabled={rows.length >= MAX_PROFILES}
          onClick={() => setWizardOpen(true)}
        >
          <Button.Prefix>
            <PlusIcon />
          </Button.Prefix>
          New profile
        </Button>
      </Flex>

      <Flex gap={16} flexWrap="wrap">
        <KpiCard
          label="Profiles"
          value={kpis.profiles}
          detail={`${kpis.live} live`}
        />
        <KpiCard
          label="Live"
          value={kpis.live}
          detail={`of ${kpis.profiles} profile${kpis.profiles === 1 ? "" : "s"}`}
          tone={kpis.live > 0 ? "good" : "neutral"}
        />
        <KpiCard
          label="Needs attention"
          value={kpis.attention}
          detail="not deployed, route out of date or shadowed"
          tone={kpis.attention > 0 ? "warn" : "neutral"}
        />
        <KpiCard
          label="Rules"
          value={ruleTotals.rules}
          detail={`${ruleTotals.exceptions} exception${ruleTotals.exceptions === 1 ? "" : "s"}, all profiles`}
        />
        <KpiCard
          label="No rules yet"
          value={kpis.empty}
          detail="profiles with nothing to apply"
          tone={kpis.empty > 0 ? "warn" : "neutral"}
        />
      </Flex>

      {overlaps.length > 0 && (
        <Notice
          tone={
            overlaps.some((f) => f.kind === "shadowed") ? "warning" : "neutral"
          }
          title={`${overlaps.length} pair${overlaps.length === 1 ? "" : "s"} of profiles may take the same events`}
        >
          <Flex flexDirection="column" gap={4}>
            <Text>
              Routing is first match wins, so where two matchers fit the same
              event, the profile higher in the order takes it. Use the arrows in
              the Order column to change who wins.
            </Text>
            {overlaps.slice(0, 5).map((f) => (
              <Text key={`${f.earlier.id}>${f.later.id}`}>
                {describeOverlap(f)}
              </Text>
            ))}
            {overlaps.length > 5 && (
              <Text>and {overlaps.length - 5} more.</Text>
            )}
          </Flex>
        </Notice>
      )}

      {routeOrderPlan && (
        <Notice
          tone="warning"
          title="Route order differs from profile order"
          action={
            <Button
              variant="emphasized"
              disabled={orderDirty}
              onClick={applyOrder.show}
            >
              Apply order...
            </Button>
          }
        >
          The routes in OpenPipeline are not in the order shown here, so a
          profile lower in the table may be taking events from one above it.{" "}
          {orderDirty
            ? "Save the new order first, then apply it."
            : "Applying moves only this app's routes, into the places they already occupy. Other routes stay where they are."}
        </Notice>
      )}

      <QuickTabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "all", label: "All", count: tabCounts.all },
          {
            value: "attention",
            label: "Needs attention",
            count: tabCounts.attention,
          },
          { value: "live", label: "Live", count: tabCounts.live },
          { value: "empty", label: "No rules", count: tabCounts.empty },
        ]}
      />

      <FilterBar
        onFilterChange={(v) =>
          setFilters({
            query: readText(v, "query"),
            statuses: readStrings(v, "statuses"),
            breadth: readStrings(v, "breadth"),
            contents: readStrings(v, "contents"),
          })
        }
      >
        {searchFilterItem("query", "Search", "Name or matcher")}
        {selectFilterItem(
          "statuses",
          "Status",
          (
            [
              "not-deployed",
              "deployed",
              "live",
              "outdated",
              "changes-pending",
              "shadowed",
              "not-routed",
            ] as ProfileStatusKey[]
          ).map((k) => ({ value: k, label: PROFILE_STATUS_LABEL[k] })),
        )}
        {selectFilterItem("breadth", "Matches", [
          { value: "every", label: "Every event" },
          { value: "narrow", label: "A subset" },
          { value: "unset", label: "Matcher not set" },
        ])}
        {selectFilterItem("contents", "Rules", [
          { value: "has-rules", label: "Has rules" },
          { value: "empty", label: "No rules yet" },
        ])}
        <FilterBar.ResetButton onClick={() => setFilters(NO_PROFILE_FILTERS)} />
      </FilterBar>
      {(hasProfileFilters(filters) || tab !== "all") && (
        <Text>
          Showing {shownRows.length} of {fleetRows.length} profiles.
        </Text>
      )}

      <AppTable data={shownRows} columns={columns} fullWidth>
        <AppTable.Pagination
          defaultPageSize={10}
          pageSizeOptions={[10, 20, 50]}
        />
      </AppTable>

      {shownIssues.length > 0 && (
        <Surface padding={16}>
          <Flex flexDirection="column" gap={4}>
            <Strong>Cannot save:</Strong>
            {shownIssues.map((issue, i) => (
              <Text key={i}>{issue.message}</Text>
            ))}
          </Flex>
        </Surface>
      )}

      {issues.length > 0 && shownIssues.length === 0 && dirty && (
        <Text>
          Fill in the new profile&apos;s required fields (a route matcher) to
          enable Save.
        </Text>
      )}

      {actions.cleanupNote && <Text>{actions.cleanupNote}</Text>}

      <SaveBar
        dirty={dirty}
        saving={actions.saveState === "saving"}
        canSave={issues.length === 0}
        blockedReason="Fill in the required fields above to save."
        error={actions.saveState === "error" ? actions.saveError : null}
        saveLabel="Save profiles"
        onSave={actions.save}
        onDiscard={() => {
          setDraft(null);
          setTouched(new Set());
          clearRegistryDrafts();
        }}
      />
      <EditProfileDialog
        row={editingRow}
        profile={editingProfile}
        registry={registry}
        catchAll={catchAll}
        catchAllDraft={catchAllDraft}
        catchAllName={
          catchAll === null ? undefined : rowsById.get(catchAll)?.name
        }
        defaultName={defaultName}
        firstFields={firstFields}
        onCatchAllDraft={setCatchAllDraft}
        onDefaultName={setDefaultNameDraft}
        onFirstFields={setFirstDraft}
        onUpdate={update}
        onClose={() => setEditing(null)}
      />

      {wizardOpen && (
        <NewProfileWizard
          registry={{ ...registry, profiles: draft }}
          onCreate={actions.createProfile}
          onClose={() => setWizardOpen(false)}
        />
      )}

      {duplicatingRow && (
        <DuplicateProfileDialog
          key={duplicatingRow.id}
          registry={{ ...registry, profiles: draft }}
          source={{
            name: duplicatingRow.name,
            matcher: duplicatingRow.matcher,
          }}
          onDuplicate={(name, matcher) =>
            actions.duplicateNow(duplicatingRow.id, name, matcher)
          }
          onClose={() => setDuplicating(null)}
        />
      )}

      <ApplyOrderDialog apply={applyOrder} plan={routeOrderPlan} />

      <RemoveProfileDialog
        key={removingProfile?.id ?? "none"}
        profile={removingProfile}
        deployed={Boolean(
          removingProfile &&
          status.pipelines?.has(removingProfile.pipelineCustomId),
        )}
        checked={status.pipelines !== null}
        ruleCount={
          fleetRows.find((r) => r.id === removingProfile?.id)?.ruleCount ?? null
        }
        onConfirm={(withBackup) =>
          actions.removeProfileNow(removingProfile, withBackup)
        }
        onCancel={() => setRemoving(null)}
      />
    </Flex>
  );
};
