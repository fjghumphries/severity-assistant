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
  ProgressBar,
  ProgressCircle,
} from "@dynatrace/strato-components/content";
import { Modal } from "@dynatrace/strato-components/overlays";
import { type DataTableColumnDef } from "@dynatrace/strato-components/tables";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CriticalIcon,
  PlusIcon,
} from "@dynatrace/strato-icons";
import { stateClient } from "@dynatrace-sdk/client-state";

import { useProfiles, useSharedRegistry } from "../lib/config/ProfileContext";
import {
  catchAllId,
  DEFAULT_PROFILE_ID,
  DEFAULT_PROFILE_NAME,
  effectiveRegistry,
  listProfiles,
  MAX_PROFILES,
  removedProfileIds,
  rulesKeyFor,
} from "../lib/config/profiles";
import {
  clearProfileRules,
  deleteProfileRules,
} from "../lib/config/profileCleanup";
import {
  notifyStateChanged,
  useRefetchOnStatePrefix,
} from "../lib/config/stateEvents";
import { useRuleCount } from "../lib/config/useRuleCount";
import { useAllRules } from "../lib/config/useAllRules";
import { profileBudget, type ProfileBudget } from "../lib/fleet/budget";
import {
  moveProfile,
  orderedProfileIds,
  ordinal,
  routeOrderIds,
} from "../lib/config/profileOrder";
import {
  describeOverlap,
  findOverlaps,
  singleValuedFieldsOf,
} from "../lib/config/matcherOverlap";
import { planDuplicate } from "../lib/config/duplicateProfile";
import { DuplicateProfileDialog } from "./profiles/DuplicateProfileDialog";
import { useCannotReadPipelines } from "../lib/config/SettingsAccess";
import { usePendingProfiles } from "../lib/config/usePendingProfiles";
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
import { type ProfilesPatch, useSaveProfiles } from "../lib/config/useRegistry";
import { SaveBar } from "../components/SaveBar";
import { validateRegistry } from "../lib/config/validateRegistry";
import {
  describeWriteError,
  PIPELINES_SCHEMA_ID,
  readLivePipeline,
  readPipelineIndex,
  readRouting,
  writeRouting,
} from "../lib/deploy/pipelineApi";
import {
  downloadBackup,
  downloadTextFile,
  makeBackup,
} from "../lib/backup/backupFile";
import {
  makeRulesExport,
  rulesExportFileName,
} from "../lib/backup/rulesExport";
import { readAllRulesChecked } from "../lib/config/readAllRules";
import { uninstallPipeline } from "../lib/deploy/uninstall";
import {
  describeRouteStateFor,
  isLastAppRoute,
  planRouteOrder,
  routeOrderDiffers,
  type RoutingEntry,
} from "../lib/deploy/routing";
import type { Profile, RoleRegistry } from "../lib/types/registry";
import { HelpTip } from "../components/HelpTip";
import { describeMatcher, labelsFromRoles } from "../lib/config/matcherText";
import { PageHeader } from "../components/PageHeader";
import { useFlowStatus } from "../lib/config/FlowStatus";
import { NewProfileWizard } from "./profiles/NewProfileWizard";
import { ProfileEditor } from "./profiles/ProfileEditor";
import { AppTable } from "../components/AppTable";
import { KpiCard } from "../components/KpiCard";
import { BudgetCell } from "../components/BudgetCell";
import { ProfileRouteSwitch } from "./profiles/ProfileRouteSwitch";
import { QuickTabs } from "../components/QuickTabs";
import { isException } from "../lib/types/rule";
import { Notice } from "../components/Notice";

/** From this many profiles the page warns that the tenant limit is near. */
const NEAR_PROFILE_LIMIT = Math.floor(MAX_PROFILES * 0.9);

type RouteState = "absent" | "disabled" | "shadowed" | "live" | "outdated";

interface Status {
  /** customId -> objectId of deployed pipelines; null while loading or unreadable. */
  pipelines: Map<string, string> | null;
  routing: RoutingEntry[] | null;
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
  /** The one profile that takes every event no other profile takes. */
  catchAll: boolean;
}

/** A row with what the filters and the status column need. */
interface FleetRow extends Row {
  /** Same as `routeMatcher`; the name the shared filters read. */
  matcher: string;
  status: ProfileStatusKey;
  ruleCount: number | null;
  ruleCountFailed: boolean;
  /** Position among the profiles, 0-based: the order their routes should have. */
  order: number;
  /** How full the fuller platform budget is (lookup data or processors); null until read. */
  budget: ProfileBudget | null;
  /** The catch-all's route has another app route below it (it must be last). */
  catchAllNotLast: boolean;
}

const STATUS_TONE: Record<
  ProfileStatusKey,
  "neutral" | "success" | "warning" | "critical"
> = {
  loading: "neutral",
  "no-access": "warning",
  "not-deployed": "warning",
  deployed: "success",
  live: "success",
  outdated: "warning",
  "changes-pending": "warning",
  shadowed: "critical",
  "not-routed": "neutral",
};

interface RemoveDialogProps {
  profile: Pick<Row, "id" | "name" | "pipelineCustomId"> | null;
  deployed: boolean;
  checked: boolean;
  /** Does the whole removal (backup, uninstall, delete); rejects with a readable message on failure. */
  onConfirm: (backup: boolean) => Promise<void>;
  onCancel: () => void;
}

/**
 * Removing a profile deletes it at once: its rules, and its pipeline and route from the tenant. Because
 * that cannot be undone, the person types the profile's name to confirm, and can save a backup first:
 * the profile's rules and settings (importable again under Settings) and, if deployed, its pipeline.
 */
const RemoveDialog = ({
  profile,
  deployed,
  checked,
  onConfirm,
  onCancel,
}: RemoveDialogProps) => {
  const ruleCount =
    useRuleCount(profile?.id ?? DEFAULT_PROFILE_ID)?.total ?? null;
  const [backup, setBackup] = useState(true);
  const [typed, setTyped] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = profile !== null && typed.trim() === profile.name;

  const remove = async () => {
    if (!profile || !matches) return;
    setError(null);
    setWorking(true);
    try {
      await onConfirm(backup);
      setTyped("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal
      title={`Remove profile "${profile?.name ?? ""}"?`}
      show={profile !== null}
      size="small"
      onDismiss={() => {
        if (working) return;
        setTyped("");
        setError(null);
        onCancel();
      }}
      footer={
        <Flex gap={8}>
          <Button
            variant="accent"
            color="critical"
            disabled={working || !matches}
            onClick={() => void remove()}
          >
            {working ? "Removing..." : "Remove profile"}
          </Button>
          <Button
            variant="default"
            disabled={working}
            onClick={() => {
              setTyped("");
              setError(null);
              onCancel();
            }}
          >
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={12}>
        <Text>
          Permanently deletes its {ruleCount ?? "stored"} rule
          {ruleCount === 1 ? "" : "s"}
          {deployed ? ", pipeline and route" : ""}. Severities already written
          stay.
        </Text>
        {!deployed && !checked && (
          <Text>
            Could not check whether its pipeline is deployed: if it is,
            uninstall it on the Pipeline screen first.
          </Text>
        )}
        <Checkbox value={backup} onChange={setBackup} disabled={working}>
          Download a backup first: its rules and settings
          {deployed ? " and its pipeline" : ""}
        </Checkbox>
        <Flex flexDirection="column" gap={2}>
          <Paragraph>
            Type <Strong>{profile?.name ?? ""}</Strong> to confirm
          </Paragraph>
          <TextInput
            value={typed}
            onChange={setTyped}
            disabled={working}
            placeholder={profile?.name ?? ""}
            aria-label="Type the profile name to confirm"
          />
        </Flex>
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

/** Choose, create, configure and remove profiles. Every profile, including the first one, is edited here. */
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
  // The order of the specific profiles as drafted (full list, catch-all excluded); undefined = unchanged.
  const [orderDraft, setOrderDraft] = useState<string[] | undefined>(undefined);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyState, setApplyState] = useState<"idle" | "writing" | "error">(
    "idle",
  );
  const [applyError, setApplyError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({
    pipelines: null,
    routing: null,
  });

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
  // Publishing, routing or removing a pipeline elsewhere in the app changes these statuses.
  useRefetchOnStatePrefix("severity-assistant.", loadStatus);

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
  type FirstFields = Pick<
    RoleRegistry,
    "routeMatcher" | "defaultSeverity" | "securityContext"
  >;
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
      savedCatchAll === row.id
        ? "true"
        : ((row.isDefault
            ? registry?.routeMatcher
            : stored.find((p) => p.id === row.id)?.routeMatcher) ??
          row.routeMatcher),
    [registry, stored, savedCatchAll],
  );

  const rows: Row[] = useMemo(() => {
    if (!registry || !draft) return [];
    const storedIds = new Set(stored.map((p) => p.id));
    return [
      ...(registry.defaultProfileRemoved
        ? []
        : [
            {
              id: DEFAULT_PROFILE_ID,
              name: defaultName,
              isDefault: true,
              routeMatcher:
                catchAll === DEFAULT_PROFILE_ID
                  ? "true"
                  : (firstFields?.routeMatcher ?? registry.routeMatcher),
              pipelineCustomId: registry.pipelineCustomId,
              active: profileId === DEFAULT_PROFILE_ID,
              unsaved: false,
              catchAll: catchAll === DEFAULT_PROFILE_ID,
            },
          ]),
      ...draft.map((p) => ({
        id: p.id,
        name: p.name,
        isDefault: false,
        routeMatcher: catchAll === p.id ? "true" : p.routeMatcher,
        pipelineCustomId: p.pipelineCustomId,
        active: profileId === p.id,
        unsaved: !storedIds.has(p.id),
        catchAll: catchAll === p.id,
      })),
    ];
  }, [registry, draft, stored, profileId, catchAll, defaultName, firstFields]);

  // The profiles as drafted, with the drafted order and catch-all, for everything that depends on order.
  const orderRegistry = useMemo(
    () =>
      registry
        ? {
            ...registry,
            profiles: draft ?? [],
            catchAllProfileId: catchAll ?? undefined,
            profileOrder: orderDraft ?? registry.profileOrder,
          }
        : null,
    [registry, draft, catchAll, orderDraft],
  );
  const orderIds = useMemo(
    () => orderedProfileIds(orderRegistry),
    [orderRegistry],
  );
  const moveRow = useCallback(
    (id: string, delta: -1 | 1) => {
      const next = moveProfile(orderRegistry, id, delta);
      if (next) setOrderDraft(next);
    },
    [orderRegistry],
  );

  // Where two matchers may fit the same event the higher profile takes it; the catch-all overlaps
  // everyone by design, so it is left out.
  const overlaps = useMemo(
    () =>
      registry
        ? findOverlaps(
            orderIds
              .filter((id) => id !== catchAll)
              .flatMap((id) => {
                const r = rows.find((x) => x.id === id);
                return r ? [{ id, name: r.name, matcher: r.routeMatcher }] : [];
              }),
            singleValuedFieldsOf(registry.roles),
          )
        : [],
    [registry, orderIds, catchAll, rows],
  );
  const overlapIds = useMemo(
    () => new Set(overlaps.flatMap((f) => [f.earlier.id, f.later.id])),
    [overlaps],
  );

  // The saved order against the live route list: shown, never applied silently.
  const routeIds = useMemo(
    () =>
      registry && status.pipelines
        ? routeOrderIds(registry, status.pipelines)
        : null,
    [registry, status.pipelines],
  );
  const routeOrderPlan = useMemo(
    () =>
      routeIds && status.routing && routeOrderDiffers(status.routing, routeIds)
        ? planRouteOrder(status.routing, routeIds)
        : null,
    [routeIds, status.routing],
  );

  const update = (id: string, patch: Partial<Profile>) => {
    setTouched((t) => new Set(t).add(id));
    setDraft((d) =>
      d ? d.map((p) => (p.id === id ? { ...p, ...patch } : p)) : d,
    );
  };

  const { data: allRules } = useAllRules(registry);
  const pendingProfiles = usePendingProfiles();
  const cannotRead = useCannotReadPipelines();
  const [filters, setFilters] = useState<ProfileFilters>(NO_PROFILE_FILTERS);

  const statusKeyOf = useCallback(
    (row: Row): ProfileStatusKey => {
      if (cannotRead) return "no-access";
      if (status.pipelines === null) return "loading";
      if (!status.pipelines.has(row.pipelineCustomId)) return "not-deployed";
      const route = routeStateOf(row.pipelineCustomId, savedMatcherOf(row));
      if (route === null) return "deployed";
      // Deployed, but the rules have changed since: the route state alone would say all is well.
      if (
        pendingProfiles.has(row.id) &&
        (route === "live" || route === "disabled")
      )
        return "changes-pending";
      return route === "live"
        ? "live"
        : route === "outdated"
          ? "outdated"
          : route === "shadowed"
            ? "shadowed"
            : "not-routed";
    },
    [status, routeStateOf, savedMatcherOf, pendingProfiles, cannotRead],
  );

  const fleetRows: FleetRow[] = useMemo(
    () =>
      rows
        .map((r) => {
          const read = allRules?.find((x) => x.profileId === r.id);
          return {
            ...r,
            matcher: r.routeMatcher,
            status: statusKeyOf(r),
            ruleCount: read && !read.failed ? read.rules.length : null,
            ruleCountFailed: read?.failed ?? false,
            order: orderIds.indexOf(r.id),
            budget:
              registry && read && !read.failed
                ? profileBudget(read.rules, effectiveRegistry(registry, r.id))
                : null,
            catchAllNotLast: (() => {
              if (savedCatchAll !== r.id || !status.routing) return false;
              const objectId = status.pipelines?.get(r.pipelineCustomId);
              return objectId
                ? !isLastAppRoute(status.routing, objectId)
                : false;
            })(),
          };
        })
        .sort((a, b) => a.order - b.order),
    [rows, allRules, registry, orderIds, statusKeyOf, savedCatchAll, status],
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

  const onlyOneProfile = listProfiles(registry).length <= 1;

  const matcherLabels = useMemo(
    () => labelsFromRoles(registry?.roles ?? []),
    [registry],
  );

  const columns: DataTableColumnDef<FleetRow>[] = useMemo(
    () => [
      {
        id: "order",
        width: "content",
        header: "Order",
        accessor: (row: FleetRow) => row.order,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex alignItems="center" gap={4} style={{ whiteSpace: "nowrap" }}>
            <span style={{ minWidth: 44 }}>
              <Text>
                {rowData.catchAll ? "Last" : ordinal(rowData.order + 1)}
              </Text>
            </span>
            {!rowData.catchAll && (
              <>
                <Button
                  size="condensed"
                  aria-label={`Move ${rowData.name || "profile"} up`}
                  disabled={moveProfile(orderRegistry, rowData.id, -1) === null}
                  onClick={() => moveRow(rowData.id, -1)}
                >
                  <Button.Prefix>
                    <ArrowUpIcon />
                  </Button.Prefix>
                </Button>
                <Button
                  size="condensed"
                  aria-label={`Move ${rowData.name || "profile"} down`}
                  disabled={moveProfile(orderRegistry, rowData.id, 1) === null}
                  onClick={() => moveRow(rowData.id, 1)}
                >
                  <Button.Prefix>
                    <ArrowDownIcon />
                  </Button.Prefix>
                </Button>
              </>
            )}
            {overlapIds.has(rowData.id) && (
              <span title="Its matcher may fit events another profile also matches. See the note above the table.">
                <Chip color="warning" size="condensed">
                  Overlaps
                </Chip>
              </span>
            )}
          </Flex>
        ),
      },
      {
        id: "name",
        header: "Profile",
        accessor: "name",
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <Flex alignItems="center" gap={8}>
            <Strong>{rowData.name || "(unnamed)"}</Strong>
            {rowData.catchAll && (
              <Chip color="primary" size="condensed">
                Catch-all
              </Chip>
            )}
            {rowData.unsaved && (
              <Chip color="warning" size="condensed">
                Unsaved
              </Chip>
            )}
          </Flex>
        ),
      },
      {
        id: "matcher",
        header: "Matches",
        accessor: (row: FleetRow) =>
          row.catchAll
            ? "Every event no other profile takes"
            : (describeMatcher(row.routeMatcher, matcherLabels) ??
              (row.routeMatcher.trim() || "(matcher not set)")),
        cell: ({ rowData }: { rowData: FleetRow }) => {
          const m = rowData.routeMatcher.trim();
          if (rowData.catchAll)
            return <Text>Every event no other profile takes</Text>;
          if (m === "") return <Text>(matcher not set)</Text>;
          const plain = describeMatcher(m, matcherLabels);
          // Wrapped, never cut off; the exact matcher is one hover away.
          return (
            <span title={m} style={{ whiteSpace: "normal" }}>
              {plain !== null ? <Text>{plain}</Text> : <Code>{m}</Code>}
            </span>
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
        id: "room",
        width: "content",
        header: "Room used",
        accessor: (row: FleetRow) =>
          row.budget?.kind === "used" ? row.budget.percent : -1,
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <BudgetCell budget={rowData.budget} />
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
            </Flex>
          ),
      },
      {
        id: "route",
        width: "content",
        header: "Route",
        accessor: (row: FleetRow) => row.status === "live",
        cell: ({ rowData }: { rowData: FleetRow }) => (
          <ProfileRouteSwitch
            profileName={rowData.name}
            pipelineObjectId={
              status.pipelines?.get(rowData.pipelineCustomId) ?? null
            }
            matcher={savedMatcherOf(rowData)}
            routeDescription={
              registry
                ? effectiveRegistry(registry, rowData.id).routeDescription
                : undefined
            }
            catchAll={savedCatchAll === rowData.id}
            route={routeStateOf(
              rowData.pipelineCustomId,
              savedMatcherOf(rowData),
            )}
            upToDate={!pendingProfiles.has(rowData.id)}
            pipelines={status.pipelines}
            onChanged={() => {
              void loadStatus();
              refreshFlowStatus();
            }}
          />
        ),
      },
      {
        id: "issue",
        header: "Main issue",
        accessor: (row: FleetRow) => profileIssue(row)?.text ?? "",
        minWidth: 320,
        cell: ({ rowData }: { rowData: FleetRow }) => {
          const issue = profileIssue(rowData);
          if (!issue) return <Text>-</Text>;
          // Wrapped, never cut off: the text is the whole point of the column.
          return (
            <span title={issue.text} style={{ whiteSpace: "normal" }}>
              <HealthIndicator status={issue.tone}>
                <HealthIndicator.Label>{issue.text}</HealthIndicator.Label>
              </HealthIndicator>
            </span>
          );
        },
      },
      {
        id: "actions",
        width: "content",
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
            <Button variant="emphasized" onClick={() => setEditing(rowData.id)}>
              Edit
            </Button>
            <span
              title={
                rowData.unsaved
                  ? "Save the profile first: only saved rules can be copied"
                  : rows.length >= MAX_PROFILES
                    ? `A tenant is limited to ${MAX_PROFILES} profiles`
                    : undefined
              }
            >
              <Button
                variant="emphasized"
                disabled={rowData.unsaved || rows.length >= MAX_PROFILES}
                onClick={() => setDuplicating(rowData.id)}
              >
                Duplicate...
              </Button>
            </span>
            <span
              title={
                onlyOneProfile
                  ? "It is the only profile: create another before removing it"
                  : undefined
              }
            >
              <Button
                variant="emphasized"
                color="critical"
                disabled={onlyOneProfile}
                onClick={() => setRemoving(rowData.id)}
              >
                Remove
              </Button>
            </span>
          </Flex>
        ),
      },
    ],
    [
      navigate,
      setProfileId,
      matcherLabels,
      onlyOneProfile,
      orderRegistry,
      moveRow,
      overlapIds,
      rows.length,
      status.pipelines,
      savedMatcherOf,
      routeStateOf,
      registry,
      savedCatchAll,
      pendingProfiles,
      loadStatus,
      refreshFlowStatus,
    ],
  );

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

  const createProfile = async (p: Profile, options: { catchAll: boolean }) => {
    const next = [...draft, p];
    // Making it the catch-all moves the single flag to it: there is never a second one.
    await saveProfiles(
      next,
      options.catchAll ? { catchAllProfileId: p.id } : {},
    );
    setDraft(next);
    await refetch();
    setProfileId(p.id);
    void loadStatus();
    refreshFlowStatus();
  };

  /** Writes the saved profile order into the live route list: only the app's own slots change. */
  const applyRouteOrder = async () => {
    if (!registry) return;
    setApplyState("writing");
    setApplyError(null);
    try {
      // Read fresh: routing is one object for the whole tenant and anyone may have changed it.
      const [live, pipelines] = await Promise.all([
        readRouting(),
        readPipelineIndex(),
      ]);
      const plan = planRouteOrder(
        live.value.routingEntries,
        routeOrderIds(registry, pipelines),
      );
      if (plan.changed) await writeRouting(live, plan.entries);
      setApplyOpen(false);
      setApplyState("idle");
      void loadStatus();
      refreshFlowStatus();
    } catch (e) {
      setApplyState("error");
      setApplyError(describeWriteError(e));
    }
  };

  /** Copies a saved profile: a new profile with the source's rules, under a new name and matcher. */
  const duplicateNow = async (
    sourceId: string,
    name: string,
    matcher: string,
  ) => {
    if (!registry) return;
    const all = await readAllRulesChecked({ ...registry, profiles: stored });
    const read = all.find((x) => x.profileId === sourceId);
    if (!read || read.failed)
      throw new Error("Its rules could not be read, so nothing was copied.");
    const { profile, rules } = planDuplicate(
      { ...registry, profiles: draft },
      sourceId,
      name,
      matcher,
      read.rules,
    );
    const next = [...draft, profile];
    await saveProfiles(next, {});
    setDraft(next);
    await refetch();
    const key = rulesKeyFor(profile.id);
    try {
      await stateClient.setAppState({
        key,
        body: { value: JSON.stringify(rules) },
      });
      notifyStateChanged(key);
      setCleanupNote(
        `Duplicated "${read.profileName}" as "${profile.name}": ${rules.length} rule${rules.length === 1 ? "" : "s"} copied. It is not deployed and has no route yet.`,
      );
    } catch {
      setCleanupNote(
        `"${profile.name}" was created, but its rules could not be copied. Add them on Rules, or remove it and duplicate again.`,
      );
    }
    void loadStatus();
    refreshFlowStatus();
  };

  /** Removes a profile at once: optional backup, then its pipeline and route, the profile, its rules. */
  const removeProfileNow = async (
    p: Pick<Row, "id" | "name" | "pipelineCustomId" | "isDefault"> | null,
    withBackup: boolean,
  ) => {
    if (!p || !registry) return;
    if (listProfiles(registry).length <= 1)
      throw new Error(
        "It is the only profile. Create another one before removing it.",
      );
    const live = await readLivePipeline(p.pipelineCustomId).catch(() => null);
    if (withBackup) {
      const all = await readAllRulesChecked({ ...registry, profiles: stored });
      const read = all.find((x) => x.profileId === p.id);
      if (!read || read.failed)
        throw new Error(
          "Its rules could not be read to back them up, so nothing was removed.",
        );
      // The first profile is the registry's own fields, so its backup carries the whole registry.
      const file = makeRulesExport(
        p.isDefault
          ? registry
          : { ...registry, profiles: stored.filter((x) => x.id === p.id) },
        { [p.id]: read.rules },
      );
      downloadTextFile(
        JSON.stringify(file, null, 2),
        rulesExportFileName(file.createdAt),
      );
      if (live)
        downloadBackup(makeBackup("pipeline", PIPELINES_SCHEMA_ID, live));
    }
    if (live) {
      try {
        await uninstallPipeline(p.pipelineCustomId);
      } catch (e) {
        throw new Error(
          `Its pipeline could not be uninstalled, so nothing was removed: ${describeWriteError(e)}`,
          { cause: e },
        );
      }
    }
    // Removing the catch-all also clears the flag, so nothing is left pointing at it.
    const clearCatchAll =
      savedCatchAll === p.id ? { catchAllProfileId: null } : {};
    if (p.isDefault) {
      await saveProfiles(stored, {
        ...clearCatchAll,
        defaultProfileRemoved: true,
      });
    } else {
      await saveProfiles(
        stored.filter((x) => x.id !== p.id),
        clearCatchAll,
      );
      setDraft((d) => (d ? d.filter((x) => x.id !== p.id) : d));
    }
    await refetch();
    try {
      if (p.isDefault) await clearProfileRules(p.id);
      else await deleteProfileRules(p.id);
      setCleanupNote(
        `Removed "${p.name}": its rules${live ? ", pipeline and route" : ""} are deleted.`,
      );
    } catch {
      setCleanupNote(
        `Removed "${p.name}", but its stored rules could not be deleted. They are no longer used.`,
      );
    }
    notifyStateChanged(rulesKeyFor(p.id));
    if (profileId === p.id) {
      const left = listProfiles({
        ...registry,
        defaultProfileRemoved: p.isDefault
          ? true
          : registry.defaultProfileRemoved,
        profiles: p.isDefault ? stored : stored.filter((x) => x.id !== p.id),
      });
      setProfileId(left[0]?.id ?? DEFAULT_PROFILE_ID);
    }
    setRemoving(null);
    void loadStatus();
    refreshFlowStatus();
  };

  const save = () => {
    setSaveState("saving");
    setSaveError(null);
    const removed = removedProfileIds(stored, draft);
    const patch: ProfilesPatch = {};
    if (catchAllDraft !== undefined) patch.catchAllProfileId = catchAllDraft;
    if (defaultNameDraft !== undefined)
      patch.defaultProfileName = defaultNameDraft.trim();
    if (firstDraft !== undefined) patch.firstProfile = firstDraft;
    if (orderDraft !== undefined) patch.profileOrder = orderDraft;
    saveProfiles(draft, patch)
      .then(() => refetch())
      .then(() => {
        setCatchAllDraft(undefined);
        setDefaultNameDraft(undefined);
        setFirstDraft(undefined);
        setOrderDraft(undefined);
      })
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
  const removingProfile = rows.find((r) => r.id === removing) ?? null;
  const editingRow = rows.find((r) => r.id === editing) ?? null;
  const duplicatingRow = rows.find((r) => r.id === duplicating) ?? null;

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
              onClick={() => {
                setApplyError(null);
                setApplyState("idle");
                setApplyOpen(true);
              }}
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
          setCatchAllDraft(undefined);
          setDefaultNameDraft(undefined);
          setFirstDraft(undefined);
          setOrderDraft(undefined);
        }}
      />

      <Modal
        title={`Edit profile "${editingRow?.name ?? ""}"`}
        show={editingRow !== null}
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
        {editingRow && (
          <Flex flexDirection="column" gap={12}>
            <Flex flexDirection="column" gap={2} style={{ maxWidth: 360 }}>
              <Paragraph>Name</Paragraph>
              <TextInput
                value={editingRow.name}
                onChange={(value) =>
                  editingRow.isDefault
                    ? setDefaultNameDraft(value)
                    : update(editingRow.id, { name: value })
                }
              />
            </Flex>
            <Flex flexDirection="column" gap={4}>
              <Checkbox
                value={catchAll === editingRow.id}
                onChange={(checked) =>
                  setCatchAllDraft(
                    checked
                      ? editingRow.id
                      : catchAll === editingRow.id
                        ? null
                        : catchAllDraft,
                  )
                }
              >
                Catch-all: take every event no other profile takes
              </Checkbox>
              <Text>
                A catch-all is always placed after the other profiles, so a
                specific profile always wins. There can be only one
                {catchAll !== null && catchAll !== editingRow.id
                  ? `: ticking this moves it from "${rows.find((r) => r.id === catchAll)?.name ?? "another profile"}".`
                  : "."}
              </Text>
            </Flex>
            {editingRow.isDefault
              ? firstFields && (
                  <ProfileEditor
                    profile={{
                      id: DEFAULT_PROFILE_ID,
                      name: defaultName,
                      pipelineCustomId: registry.pipelineCustomId,
                      ...firstFields,
                    }}
                    hideMatcher={catchAll === DEFAULT_PROFILE_ID}
                    onChange={(patch) =>
                      setFirstDraft({
                        routeMatcher:
                          patch.routeMatcher ?? firstFields.routeMatcher,
                        defaultSeverity:
                          patch.defaultSeverity ?? firstFields.defaultSeverity,
                        securityContext:
                          patch.securityContext ?? firstFields.securityContext,
                      })
                    }
                  />
                )
              : editingProfile && (
                  <ProfileEditor
                    profile={editingProfile}
                    hideMatcher={catchAll === editingProfile.id}
                    onChange={(patch) => update(editingProfile.id, patch)}
                  />
                )}
            <Text>
              Pipeline: {editingRow.pipelineCustomId}. Changes are stored when
              you click Save profiles.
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

      {duplicatingRow && (
        <DuplicateProfileDialog
          key={duplicatingRow.id}
          registry={{ ...registry, profiles: draft }}
          source={{
            name: duplicatingRow.name,
            matcher: duplicatingRow.routeMatcher,
          }}
          onDuplicate={(name, matcher) =>
            duplicateNow(duplicatingRow.id, name, matcher)
          }
          onClose={() => setDuplicating(null)}
        />
      )}

      <Modal
        title="Apply the profile order to the routes"
        show={applyOpen}
        size="medium"
        onDismiss={() => setApplyOpen(false)}
        footer={
          <Flex alignItems="center" gap={12}>
            <Button
              variant="accent"
              color="primary"
              disabled={applyState === "writing" || !routeOrderPlan}
              onClick={() => void applyRouteOrder()}
            >
              {applyState === "writing" ? "Writing..." : "Apply order"}
            </Button>
            <Button variant="emphasized" onClick={() => setApplyOpen(false)}>
              Cancel
            </Button>
          </Flex>
        }
      >
        <Flex flexDirection="column" gap={12}>
          <Text>
            Only this app&apos;s routes move. Others stay where they are. Order
            after applying:
          </Text>
          <ol style={{ margin: 0, paddingLeft: 20 }}>
            {(routeOrderPlan?.entries ?? []).map((e) => (
              <li key={e.pipelineId}>
                <Text>
                  {e.description}
                  {e.enabled ? "" : " (disabled)"}
                </Text>
              </li>
            ))}
          </ol>
          {applyState === "error" && applyError && <Text>{applyError}</Text>}
        </Flex>
      </Modal>

      <RemoveDialog
        key={removingProfile?.id ?? "none"}
        profile={removingProfile}
        deployed={Boolean(
          removingProfile &&
          status.pipelines?.has(removingProfile.pipelineCustomId),
        )}
        checked={status.pipelines !== null}
        onConfirm={(withBackup) =>
          removeProfileNow(removingProfile, withBackup)
        }
        onCancel={() => setRemoving(null)}
      />
    </Flex>
  );
};
