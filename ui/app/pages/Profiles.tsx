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
import { Checkbox, TextInput } from "@dynatrace/strato-components/forms";
import { FilterBar } from "@dynatrace/strato-components/filters";
import {
  Chip,
  HealthIndicator,
  ProgressCircle,
} from "@dynatrace/strato-components/content";
import { Modal } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { useProfiles, useSharedRegistry } from "../lib/config/ProfileContext";
import { DEFAULT_PROFILE_ID, removedProfileIds } from "../lib/config/profiles";
import { deleteProfileRules } from "../lib/config/profileCleanup";
import { useRuleCount } from "../lib/config/useRuleCount";
import { useAllRules } from "../lib/config/useAllRules";
import {
  filterProfiles,
  hasProfileFilters,
  inProfileTab,
  NO_PROFILE_FILTERS,
  profileIssue,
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
import { useSaveProfiles } from "../lib/config/useRegistry";
import { SaveBar } from "../components/SaveBar";
import { validateRegistry } from "../lib/config/validateRegistry";
import {
  describeWriteError,
  readPipelineIndex,
  readRouting,
} from "../lib/deploy/pipelineApi";
import { uninstallPipeline } from "../lib/deploy/uninstall";
import { describeRouteStateFor } from "../lib/deploy/routing";
import type { Profile } from "../lib/types/registry";
import { HelpTip } from "../components/HelpTip";
import { PageHeader } from "../components/PageHeader";
import { useFlowStatus } from "../lib/config/FlowStatus";
import { NewProfileWizard } from "./profiles/NewProfileWizard";
import { ProfileEditor } from "./profiles/ProfileEditor";
import { AppTable } from "../components/AppTable";
import { KpiCard } from "../components/KpiCard";
import { QuickTabs } from "../components/QuickTabs";
import { isException } from "../lib/types/rule";
import { Notice } from "../components/Notice";

type RouteState = "absent" | "disabled" | "shadowed" | "live" | "outdated";

interface Status {
  /** customId -> objectId of deployed pipelines; null while loading or unreadable. */
  pipelines: Map<string, string> | null;
  routing: { pipelineId: string; enabled: boolean; matcher: string }[] | null;
}

/** One row of the table: the profile as drafted, plus whatever the tenant says about it. */
interface Row {
  id: string;
  name: string;
  isDefault: boolean;
  routeMatcher: string;
  pipelineCustomId: string;
  active: boolean;
  unsaved: boolean;
  mode: "observe" | "live";
}

/** A row with what the filters and the status column need. */
interface FleetRow extends Row {
  /** Same as `routeMatcher`; the name the shared filters read. */
  matcher: string;
  status: ProfileStatusKey;
  ruleCount: number | null;
  ruleCountFailed: boolean;
}

const STATUS_TONE: Record<
  ProfileStatusKey,
  "neutral" | "success" | "warning" | "critical"
> = {
  loading: "neutral",
  "not-deployed": "warning",
  deployed: "success",
  live: "success",
  outdated: "warning",
  shadowed: "critical",
  "not-routed": "neutral",
};

interface RemoveDialogProps {
  profile: Profile | null;
  deployed: boolean;
  checked: boolean;
  onConfirm: () => void;
  onUninstalled: () => void;
  onCancel: () => void;
}

/** Confirms removing a profile. If its pipeline is still deployed, the same step can uninstall the
 * pipeline and route (ticked by default), so a managed pipeline is not left behind in the tenant. */
const RemoveDialog = ({
  profile,
  deployed,
  checked,
  onConfirm,
  onUninstalled,
  onCancel,
}: RemoveDialogProps) => {
  const ruleCount =
    useRuleCount(profile?.id ?? DEFAULT_PROFILE_ID)?.total ?? null;
  const [alsoUninstall, setAlsoUninstall] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (!profile) return;
    setError(null);
    if (deployed && alsoUninstall) {
      setWorking(true);
      try {
        await uninstallPipeline(profile.pipelineCustomId);
        onUninstalled();
      } catch (e) {
        setError(
          `The pipeline could not be uninstalled, so the profile was not removed: ${describeWriteError(e)}`,
        );
        setWorking(false);
        return;
      }
      setWorking(false);
    }
    onConfirm();
  };

  return (
    <Modal
      title={`Remove profile "${profile?.name ?? ""}"?`}
      show={profile !== null}
      size="small"
      onDismiss={() => !working && onCancel()}
      footer={
        <Flex gap={8}>
          <Button
            variant="accent"
            color="critical"
            disabled={working}
            onClick={() => void remove()}
          >
            {working ? "Removing..." : "Remove profile"}
          </Button>
          <Button variant="emphasized" disabled={working} onClick={onCancel}>
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={12}>
        <Text>
          Removing it deletes its {ruleCount ?? "stored"} rule
          {ruleCount === 1 ? "" : "s"} from the app when you click Save
          profiles. This cannot be undone.
        </Text>
        {deployed && (
          <Checkbox
            value={alsoUninstall}
            onChange={setAlsoUninstall}
            disabled={working}
          >
            Also uninstall its pipeline and route from the tenant (recommended)
          </Checkbox>
        )}
        {deployed && !alsoUninstall && (
          <Flex gap={8} alignItems="center">
            <CriticalIcon />
            <Text>
              The pipeline stays deployed with nothing in the app pointing at
              it, and events it takes keep their severities from it.
            </Text>
          </Flex>
        )}
        {!deployed && !checked && (
          <Text>
            Could not check whether its pipeline is still deployed: make sure it
            is uninstalled.
          </Text>
        )}
        {error && (
          <Flex gap={8} alignItems="center">
            <CriticalIcon />
            <Text>{error}</Text>
          </Flex>
        )}
      </Flex>
    </Modal>
  );
};

/** Choose, create and configure profiles. The default profile's settings stay on the Settings tab. */
export const Profiles = () => {
  const navigate = useNavigate();
  const { registry, isLoading, isError, error, refetch } = useSharedRegistry();
  const location = useLocation();
  const { profileId, setProfileId } = useProfiles();
  const { refresh: refreshFlowStatus } = useFlowStatus();
  const saveProfiles = useSaveProfiles();

  const [draft, setDraft] = useState<Profile[] | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [cleanupNote, setCleanupNote] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({
    pipelines: null,
    routing: null,
  });

  useEffect(() => {
    if (draft === null && registry) setDraft(registry.profiles ?? []);
  }, [registry, draft]);

  // "+ New profile..." in the top bar lands here and opens the wizard.
  const [wizardOpen, setWizardOpen] = useState(false);
  const addRequest = (location.state as { addProfile?: number } | null)
    ?.addProfile;
  useEffect(() => {
    if (addRequest === undefined) return;
    setWizardOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [addRequest, navigate, location.pathname]);

  const loadStatus = useCallback(async () => {
    const [pipelines, routing] = await Promise.allSettled([
      readPipelineIndex(),
      readRouting(),
    ]);
    setStatus({
      pipelines: pipelines.status === "fulfilled" ? pipelines.value : null,
      routing:
        routing.status === "fulfilled"
          ? routing.value.value.routingEntries
          : null,
    });
  }, []);
  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const stored = useMemo(() => registry?.profiles ?? [], [registry]);
  const dirty =
    draft !== null && JSON.stringify(draft) !== JSON.stringify(stored);
  const issues = useMemo(
    () =>
      registry && draft
        ? validateRegistry({ ...registry, profiles: draft }).filter((i) =>
            i.field.startsWith("profiles."),
          )
        : [],
    [registry, draft],
  );
  const shownIssues = useMemo(
    () =>
      issues.filter((i) => {
        const owner = /^profiles\.([^.]+)\./.exec(i.field)?.[1];
        return owner === undefined || touched.has(owner);
      }),
    [issues, touched],
  );

  const routeStateOf = useCallback(
    (pipelineCustomId: string, matcher: string): RouteState | null => {
      if (!status.pipelines) return null;
      const objectId = status.pipelines.get(pipelineCustomId);
      if (!objectId) return "absent";
      if (!status.routing) return null;
      return describeRouteStateFor(
        status.routing.map((e) => ({
          ...e,
          description: "",
          pipelineType: "custom",
        })),
        objectId,
        matcher,
      ).state;
    },
    [status],
  );

  // The matcher the route should have is the SAVED one; unsaved edits in the table are not applied yet.
  const savedMatcherOf = useCallback(
    (row: Row): string =>
      (row.isDefault
        ? registry?.routeMatcher
        : stored.find((p) => p.id === row.id)?.routeMatcher) ??
      row.routeMatcher,
    [registry, stored],
  );

  const rows: Row[] = useMemo(() => {
    if (!registry || !draft) return [];
    const storedIds = new Set(stored.map((p) => p.id));
    return [
      {
        id: DEFAULT_PROFILE_ID,
        name: "Default",
        isDefault: true,
        routeMatcher: registry.routeMatcher,
        pipelineCustomId: registry.pipelineCustomId,
        active: profileId === DEFAULT_PROFILE_ID,
        unsaved: false,
        mode:
          registry.writeMode === "observe"
            ? ("observe" as const)
            : ("live" as const),
      },
      ...draft.map((p) => ({
        id: p.id,
        name: p.name,
        isDefault: false,
        routeMatcher: p.routeMatcher,
        pipelineCustomId: p.pipelineCustomId,
        active: profileId === p.id,
        unsaved: !storedIds.has(p.id),
        mode:
          p.writeMode === "observe" ? ("observe" as const) : ("live" as const),
      })),
    ];
  }, [registry, draft, stored, profileId]);

  const update = (id: string, patch: Partial<Profile>) => {
    setTouched((t) => new Set(t).add(id));
    setDraft((d) =>
      d ? d.map((p) => (p.id === id ? { ...p, ...patch } : p)) : d,
    );
  };

  const { data: allRules } = useAllRules(registry);
  const [filters, setFilters] = useState<ProfileFilters>(NO_PROFILE_FILTERS);

  const statusKeyOf = useCallback(
    (row: Row): ProfileStatusKey => {
      if (status.pipelines === null) return "loading";
      if (!status.pipelines.has(row.pipelineCustomId)) return "not-deployed";
      const route = routeStateOf(row.pipelineCustomId, savedMatcherOf(row));
      if (route === null) return "deployed";
      return route === "live"
        ? "live"
        : route === "outdated"
          ? "outdated"
          : route === "shadowed"
            ? "shadowed"
            : "not-routed";
    },
    [status, routeStateOf, savedMatcherOf],
  );

  const fleetRows: FleetRow[] = useMemo(
    () =>
      rows.map((r) => {
        const read = allRules?.find((x) => x.profileId === r.id);
        return {
          ...r,
          matcher: r.routeMatcher,
          status: statusKeyOf(r),
          ruleCount: read && !read.failed ? read.rules.length : null,
          ruleCountFailed: read?.failed ?? false,
        };
      }),
    [rows, allRules, statusKeyOf],
  );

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

  const columns: DataTableColumnDef<FleetRow>[] = useMemo(
    () => [
      {
        id: "name",
        header: "Profile",
        accessor: "name",
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex flexDirection="column" gap={2}>
            <Flex alignItems="center" gap={8}>
              <Strong>{rowData.name || "(unnamed)"}</Strong>
              {rowData.unsaved && (
                <Chip color="warning" size="condensed">
                  Unsaved
                </Chip>
              )}
            </Flex>
            <Text textStyle="small">
              <Code>{rowData.pipelineCustomId}</Code>
            </Text>
          </Flex>
        ),
      },
      {
        id: "matcher",
        header: "Takes",
        accessor: (row: FleetRow) =>
          row.routeMatcher.trim() || "(matcher not set)",
        cell: ({ rowData }: { rowData: FleetRow }) => {
          const m = rowData.routeMatcher.trim();
          return m === "true" ? (
            <Text>Every event</Text>
          ) : m === "" ? (
            <Text>(matcher not set)</Text>
          ) : (
            <Code>{m}</Code>
          );
        },
      },
      {
        id: "rules",
        header: "Rules",
        accessor: (row: FleetRow) => row.ruleCount ?? -1,
        alignment: "right" as const,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Text>
            {rowData.ruleCountFailed
              ? "Could not read"
              : rowData.ruleCount === null
                ? "..."
                : `${rowData.ruleCount} rule${rowData.ruleCount === 1 ? "" : "s"}`}
          </Text>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessor: (row: FleetRow) => PROFILE_STATUS_LABEL[row.status],
        cell: ({ rowData }: { rowData: FleetRow }) =>
          rowData.status === "loading" ? (
            <Text>...</Text>
          ) : (
            <Flex alignItems="center" gap={8} flexWrap="wrap">
              <Chip color={STATUS_TONE[rowData.status]} size="condensed">
                {PROFILE_STATUS_LABEL[rowData.status]}
              </Chip>
              {rowData.mode === "observe" && (
                <Chip color="primary" size="condensed">
                  Observe
                </Chip>
              )}
            </Flex>
          ),
      },
      {
        id: "issue",
        header: "Main issue",
        accessor: (row: FleetRow) => profileIssue(row)?.text ?? "",
        cell: ({ rowData }: { rowData: FleetRow }) => {
          const issue = profileIssue(rowData);
          if (!issue) return <Text>-</Text>;
          return (
            <HealthIndicator status={issue.tone}>
              <HealthIndicator.Label>{issue.text}</HealthIndicator.Label>
            </HealthIndicator>
          );
        },
      },
      {
        id: "actions",
        header: "",
        accessor: (row: FleetRow) => row.id,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex gap={8}>
            <Button
              variant="accent"
              color="primary"
              disabled={rowData.unsaved}
              onClick={() => {
                setProfileId(rowData.id);
                navigate("/rules");
              }}
            >
              Open
            </Button>
            <Button
              variant="emphasized"
              onClick={() =>
                rowData.isDefault
                  ? navigate("/settings")
                  : setEditing(rowData.id)
              }
            >
              Edit
            </Button>
            {!rowData.isDefault && (
              <Button
                variant="emphasized"
                color="critical"
                onClick={() => setRemoving(rowData.id)}
              >
                Remove
              </Button>
            )}
          </Flex>
        ),
      },
    ],
    [navigate, setProfileId],
  );

  if (isLoading || draft === null || !registry) {
    return (
      <Flex flexDirection="column" padding={32} gap={32}>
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

  const createProfile = async (p: Profile) => {
    const next = [...draft, p];
    await saveProfiles(next);
    setDraft(next);
    await refetch();
    setProfileId(p.id);
    void loadStatus();
    refreshFlowStatus();
  };

  const save = () => {
    setSaveState("saving");
    setSaveError(null);
    const removed = removedProfileIds(stored, draft);
    saveProfiles(draft)
      .then(() => refetch())
      .then(async () => {
        const results = await Promise.allSettled(
          removed.map((id) => deleteProfileRules(id)),
        );
        const failed = results.filter((r) => r.status === "rejected").length;
        const cleared = results.filter(
          (r) => r.status === "fulfilled" && r.value === "cleared",
        ).length;
        setCleanupNote(
          removed.length === 0
            ? null
            : failed > 0
              ? `${failed} removed profile(s) could not have their stored rules deleted. They are no longer used.`
              : cleared > 0
                ? "Removed profiles' rules were emptied (deleting needs the new permission: restart the dev server to grant it)."
                : "Removed profiles' stored rules were deleted.",
        );
        setSaveState("saved");
        void loadStatus();
        refreshFlowStatus();
      })
      .catch((e: Error) => {
        setSaveState("error");
        setSaveError(e.message);
      });
  };

  const editingProfile = draft.find((p) => p.id === editing) ?? null;
  const removingProfile = draft.find((p) => p.id === removing) ?? null;
  const pendingRemovals = removedProfileIds(stored, draft).length;

  return (
    <Flex flexDirection="column" padding={32} gap={32}>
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
        action={{ label: "Go to Rules", to: "/rules" }}
      />

      <Flex justifyContent="flex-end">
        <Button
          variant="accent"
          color="primary"
          onClick={() => setWizardOpen(true)}
        >
          + New profile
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
          label="Observe"
          value={kpis.observe}
          detail="writing a proposed severity only"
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
          { value: "observe", label: "Observe", count: tabCounts.observe },
          { value: "empty", label: "No rules", count: tabCounts.empty },
        ]}
      />

      <FilterBar
        onFilterChange={(v) =>
          setFilters({
            query: readText(v, "query"),
            statuses: readStrings(v, "statuses"),
            modes: readStrings(v, "modes"),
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
              "shadowed",
              "not-routed",
            ] as ProfileStatusKey[]
          ).map((k) => ({ value: k, label: PROFILE_STATUS_LABEL[k] })),
        )}
        {selectFilterItem("modes", "Mode", [
          { value: "live", label: "Live" },
          { value: "observe", label: "Observe" },
        ])}
        {selectFilterItem("breadth", "Takes", [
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

      {pendingRemovals > 0 && (
        <Text>
          {pendingRemovals} profile{pendingRemovals === 1 ? "" : "s"} will be
          removed, and the stored rules deleted, when you click Save profiles.
        </Text>
      )}
      {cleanupNote && <Text>{cleanupNote}</Text>}

      <SaveBar
        dirty={dirty}
        saving={saveState === "saving"}
        canSave={issues.length === 0}
        blockedReason="Fill in the required fields above to save."
        error={saveState === "error" ? saveError : null}
        saveLabel="Save profiles"
        onSave={save}
        onDiscard={() => {
          setDraft(null);
          setTouched(new Set());
        }}
      />

      <Modal
        title={`Edit profile "${editingProfile?.name ?? ""}"`}
        show={editingProfile !== null}
        size="large"
        onDismiss={() => setEditing(null)}
        footer={
          <Flex alignItems="center" gap={12}>
            <Text>Not saved yet: use Save profiles afterwards.</Text>
            <Button
              variant="accent"
              color="primary"
              onClick={() => setEditing(null)}
            >
              Done
            </Button>
          </Flex>
        }
      >
        {editingProfile && (
          <Flex flexDirection="column" gap={12}>
            <Flex flexDirection="column" gap={2} style={{ maxWidth: 360 }}>
              <Paragraph>Name</Paragraph>
              <TextInput
                value={editingProfile.name}
                onChange={(value) => update(editingProfile.id, { name: value })}
              />
            </Flex>
            <ProfileEditor
              profile={editingProfile}
              onChange={(patch) => update(editingProfile.id, patch)}
            />
            <Text>
              Pipeline: {editingProfile.pipelineCustomId}. Changes are stored
              when you click Save profiles.
            </Text>
          </Flex>
        )}
      </Modal>

      {wizardOpen && (
        <NewProfileWizard
          registry={{ ...registry, profiles: draft }}
          onCreate={createProfile}
          onClose={() => setWizardOpen(false)}
        />
      )}

      <RemoveDialog
        profile={removingProfile}
        deployed={Boolean(
          removingProfile &&
          status.pipelines?.has(removingProfile.pipelineCustomId),
        )}
        checked={status.pipelines !== null}
        onConfirm={() => {
          setDraft(draft.filter((x) => x.id !== removing));
          setRemoving(null);
        }}
        onUninstalled={() => {
          void loadStatus();
          refreshFlowStatus();
        }}
        onCancel={() => setRemoving(null)}
      />
    </Flex>
  );
};
