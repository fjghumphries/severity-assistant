import { useCallback, useMemo } from "react";

import { useFleetData } from "../../lib/config/FleetData";
import {
  findOverlaps,
  singleValuedFieldsOf,
} from "../../lib/config/matcherOverlap";
import {
  orderedProfileIds,
  routeOrderIds,
} from "../../lib/config/profileOrder";
import {
  DEFAULT_PROFILE_ID,
  effectiveRegistry,
} from "../../lib/config/profiles";
import { useCannotReadPipelines } from "../../lib/config/SettingsAccess";
import { usePendingProfiles } from "../../lib/config/usePendingProfiles";
import {
  describeRouteStateFor,
  planRouteOrder,
  routeOrderDiffers,
  type RouteStateName,
} from "../../lib/deploy/routing";
import type { TenantDeployState } from "../../lib/deploy/pipelineApi";
import { profileBudget } from "../../lib/fleet/budget";
import {
  catchAllNotLast,
  profileStatusKey,
  type ProfileStatusKey,
} from "../../lib/fleet/fleet";
import type { Profile, RoleRegistry } from "../../lib/types/registry";
import type { FirstFields, FleetRow, Row } from "./profileRows";

/** Stands in for the tenant until its first read finishes. */
const NOT_READ_YET: TenantDeployState = { pipelines: null, routing: null };

export interface ProfileRowsInput {
  registry: RoleRegistry | null;
  draft: Profile[] | null;
  stored: Profile[];
  profileId: string;
  /** The drafted catch-all (what the table shows), and the saved one (what the routes follow). */
  catchAll: string | null;
  savedCatchAll: string | null;
  defaultName: string;
  firstFields: FirstFields | null;
  orderDraft: string[] | undefined;
}

/**
 * Everything the Profiles table derives from the drafted profiles, the shared tenant read and the
 * order: rows with their status, overlaps between matchers, and the route-order plan. Pure
 * derivation, no writes.
 */
export function useProfileRows({
  registry,
  draft,
  stored,
  profileId,
  catchAll,
  savedCatchAll,
  defaultName,
  firstFields,
  orderDraft,
}: ProfileRowsInput) {
  // What the tenant has deployed and routed, from the one shared read (it follows every deploy).
  const { tenant, rules: allRules } = useFleetData();
  const status: TenantDeployState = tenant ?? NOT_READ_YET;
  const pendingProfiles = usePendingProfiles();
  const cannotRead = useCannotReadPipelines();

  const routeStateOf = useCallback(
    (pipelineCustomId: string, matcher: string): RouteStateName | null => {
      if (!status.pipelines) return null;
      const objectId = status.pipelines.get(pipelineCustomId);
      if (!objectId) return "absent";
      if (!status.routing) return null;
      return describeRouteStateFor(status.routing, objectId, matcher).state;
    },
    [status],
  );

  const storedById = useMemo(
    () => new Map(stored.map((p) => [p.id, p])),
    [stored],
  );

  // The matcher the route should have is the SAVED one; unsaved edits in the table are not applied yet.
  const savedMatcherOf = useCallback(
    (row: Row): string =>
      savedCatchAll === row.id
        ? "true"
        : ((row.isDefault
            ? registry?.routeMatcher
            : storedById.get(row.id)?.routeMatcher) ?? row.matcher),
    [registry, storedById, savedCatchAll],
  );

  const rows: Row[] = useMemo(() => {
    if (!registry || !draft) return [];
    return [
      ...(registry.defaultProfileRemoved
        ? []
        : [
            {
              id: DEFAULT_PROFILE_ID,
              name: defaultName,
              isDefault: true,
              matcher:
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
        matcher: catchAll === p.id ? "true" : p.routeMatcher,
        pipelineCustomId: p.pipelineCustomId,
        active: profileId === p.id,
        unsaved: !storedById.has(p.id),
        catchAll: catchAll === p.id,
      })),
    ];
  }, [
    registry,
    draft,
    storedById,
    profileId,
    catchAll,
    defaultName,
    firstFields,
  ]);
  const rowsById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);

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
  const orderIndex = useMemo(
    () => new Map(orderIds.map((id, i) => [id, i])),
    [orderIds],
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
                const r = rowsById.get(id);
                return r ? [{ id, name: r.name, matcher: r.matcher }] : [];
              }),
            singleValuedFieldsOf(registry.roles),
          )
        : [],
    [registry, orderIds, catchAll, rowsById],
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

  const statusKeyOf = useCallback(
    (row: Row): ProfileStatusKey => {
      const deployed =
        status.pipelines === null
          ? null
          : status.pipelines.has(row.pipelineCustomId);
      return profileStatusKey({
        cannotRead,
        deployed,
        route: deployed
          ? routeStateOf(row.pipelineCustomId, savedMatcherOf(row))
          : null,
        pending: pendingProfiles.has(row.id),
      });
    },
    [status, routeStateOf, savedMatcherOf, pendingProfiles, cannotRead],
  );

  const rulesById = useMemo(
    () => new Map((allRules ?? []).map((x) => [x.profileId, x])),
    [allRules],
  );

  const fleetRows: FleetRow[] = useMemo(
    () =>
      rows
        .map((r) => {
          const read = rulesById.get(r.id);
          return {
            ...r,
            status: statusKeyOf(r),
            ruleCount: read && !read.failed ? read.rules.length : null,
            ruleCountFailed: read?.failed ?? false,
            order: orderIndex.get(r.id) ?? -1,
            budget:
              registry && read && !read.failed
                ? profileBudget(read.rules, effectiveRegistry(registry, r.id))
                : null,
            catchAllNotLast: catchAllNotLast({
              profileId: r.id,
              pipelineCustomId: r.pipelineCustomId,
              savedCatchAll,
              pipelines: status.pipelines,
              routing: status.routing,
            }),
          };
        })
        .sort((a, b) => a.order - b.order),
    [rows, rulesById, registry, orderIndex, statusKeyOf, savedCatchAll, status],
  );

  return {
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
  };
}
