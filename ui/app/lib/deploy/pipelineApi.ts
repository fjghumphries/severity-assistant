import { settingsObjectsClient } from "@dynatrace-sdk/client-classic-environment-v2";
import {
  DeployPlan,
  isOurPipeline,
  LivePipeline,
  LivePipelineValue,
} from "./plan";
import { fetchAllPages } from "./pages";
import type { RoutingEntry } from "./routing";

/** The Davis-events OpenPipeline pipelines schema (docs/01, `reference/phase0/`). */
export const PIPELINES_SCHEMA_ID =
  "builtin:openpipeline.davis.events.pipelines";

/** Every pipeline settings object, all pages (the list is one call per 500, followed to the end so a
 * big tenant is not silently cut off). A page after the first carries only its cursor. */
function fetchAllPipelines(fields: string) {
  return fetchAllPages((nextPageKey) =>
    settingsObjectsClient.getSettingsObjects(
      nextPageKey
        ? { nextPageKey }
        : { schemaIds: PIPELINES_SCHEMA_ID, fields, pageSize: 500 },
    ),
  );
}

/**
 * Reads the live pipeline the app owns, identified by its `customId` (D11) -- never by display
 * name or position. Returns null when it has not been created yet. Requests `updateToken` so
 * the subsequent write is version-checked (V5): the platform rejects the PUT if anyone edited
 * the object in between, rather than silently overwriting.
 */
export async function readLivePipeline(
  customId: string,
): Promise<LivePipeline | null> {
  const items = await fetchAllPipelines("objectId,updateToken,value");
  // Filter client-side on customId rather than trusting a server filter expression: a wrong
  // filter silently returns nothing and we would then try to create a duplicate.
  const matches = items.filter((item) => isOurPipeline(item.value, customId));
  if (matches.length > 1) {
    throw new Error(
      `Found ${matches.length} pipelines with customId "${customId}". Refusing to guess which one to update.`,
    );
  }
  const found = matches[0];
  if (!found) return null;
  if (!found.objectId || !found.updateToken) {
    throw new Error(
      "The settings API returned the pipeline without an objectId/updateToken.",
    );
  }
  return {
    objectId: found.objectId,
    updateToken: found.updateToken,
    value: found.value as LivePipelineValue,
  };
}

/** The live pipeline of each given customId, from one read (absent = not deployed). Pipelines that
 * cannot be read unambiguously are left out rather than guessed at. */
export async function readLivePipelines(
  customIds: string[],
): Promise<Map<string, LivePipeline>> {
  const items = await fetchAllPipelines("objectId,updateToken,value");
  const out = new Map<string, LivePipeline>();
  for (const customId of customIds) {
    const matches = items.filter((item) => isOurPipeline(item.value, customId));
    const found = matches.length === 1 ? matches[0] : undefined;
    if (found?.objectId && found.updateToken)
      out.set(customId, {
        objectId: found.objectId,
        updateToken: found.updateToken,
        value: found.value as LivePipelineValue,
      });
  }
  return out;
}

/** customId -> objectId of every pipeline in the tenant: one call, for status overviews. */
export async function readPipelineIndex(): Promise<Map<string, string>> {
  const items = await fetchAllPipelines("objectId,value");
  const index = new Map<string, string>();
  for (const item of items) {
    const customId = (item.value as { customId?: unknown } | undefined)
      ?.customId;
    if (item.objectId && typeof customId === "string")
      index.set(customId, item.objectId);
  }
  return index;
}

/** What the tenant has deployed: every pipeline's object id by customId, and the route list. Each is
 * null when that read failed, so a screen can say "could not read" instead of "nothing deployed". */
export interface TenantDeployState {
  pipelines: Map<string, string> | null;
  routing: RoutingEntry[] | null;
}

/** The two small settings reads every status view needs, as one. Never throws. */
export async function readTenantDeployState(): Promise<TenantDeployState> {
  const [pipelines, routing] = await Promise.allSettled([
    readPipelineIndex(),
    readRouting(),
  ]);
  return {
    pipelines: pipelines.status === "fulfilled" ? pipelines.value : null,
    routing:
      routing.status === "fulfilled"
        ? routing.value.value.routingEntries
        : null,
  };
}

/** Version-checked update of a settings object when `live` is given (a concurrent edit is rejected by
 * the platform, not overwritten), otherwise a create. Replaces the whole value. */
async function upsertSetting(
  schemaId: string,
  live: { objectId: string; updateToken: string } | null,
  value: object,
): Promise<void> {
  if (live) {
    await settingsObjectsClient.putSettingsObjectByObjectId({
      objectId: live.objectId,
      body: { value, updateToken: live.updateToken },
    });
    return;
  }
  await settingsObjectsClient.postSettingsObjects({
    body: [{ schemaId, scope: "environment", value }],
  });
}

/** Writes the planned pipeline. Update is version-checked via the token captured at read time;
 * a concurrent edit surfaces as an error instead of being overwritten (D11.4). Does NOT touch
 * routing -- that is a separate, explicitly confirmed action (D6b). */
export async function writePipeline(
  plan: DeployPlan,
  live: LivePipeline | null,
): Promise<void> {
  if (plan.mode === "update" && !live)
    throw new Error(
      "Update plan without a live pipeline -- re-read and re-plan.",
    );
  await upsertSetting(
    PIPELINES_SCHEMA_ID,
    plan.mode === "update" ? live : null,
    plan.merged,
  );
}

/** Restores a backed-up pipeline value. Updates the live object (version-checked) when there is
 * one, otherwise re-creates it. Replaces the whole value -- anything added since is lost. */
export function restorePipeline(
  live: LivePipeline | null,
  value: LivePipelineValue,
): Promise<void> {
  return upsertSetting(PIPELINES_SCHEMA_ID, live, value);
}

/** Deletes the app's pipeline (version-checked). The caller must remove its route first: a routing
 * entry pointing at a deleted pipeline is rejected or leaves events unprocessed. */
export async function deletePipeline(live: LivePipeline): Promise<void> {
  await settingsObjectsClient.deleteSettingsObjectByObjectId({
    objectId: live.objectId,
    updateToken: live.updateToken,
  });
}

/** The Davis-events routing schema: ONE tenant-wide object holding the ordered entry list. */
export const ROUTING_SCHEMA_ID = "builtin:openpipeline.davis.events.routing";

export interface LiveRouting {
  /** False on a tenant that never saved a route: the built-in default route is shown in Settings but
   * there is no settings object behind it yet. The first write then creates it. */
  exists?: boolean;
  objectId: string;
  updateToken: string;
  /** The full settings `value`, kept whole so unknown properties survive a write. */
  value: { routingEntries: RoutingEntry[]; [key: string]: unknown };
}

export async function readRouting(): Promise<LiveRouting> {
  const result = await settingsObjectsClient.getSettingsObjects({
    schemaIds: ROUTING_SCHEMA_ID,
    fields: "objectId,updateToken,value",
    pageSize: 10,
  });
  if (result.items.length === 0) {
    // Nothing to update yet. (A missing read grant looks the same, since Settings answers it with an
    // empty list; the create below would then be refused and say so.)
    return {
      exists: false,
      objectId: "",
      updateToken: "",
      value: { routingEntries: [] },
    };
  }
  if (result.items.length !== 1) {
    throw new Error(
      `Expected exactly one routing settings object, found ${result.items.length}.`,
    );
  }
  const item = result.items[0];
  const value = item.value as LiveRouting["value"] | undefined;
  if (
    !item.objectId ||
    !item.updateToken ||
    !value ||
    !Array.isArray(value.routingEntries)
  ) {
    throw new Error(
      "The routing settings object came back without objectId/updateToken/routingEntries.",
    );
  }
  return { objectId: item.objectId, updateToken: item.updateToken, value };
}

/** Version-checked write of the full routing entry list (D6b). A concurrent edit is rejected by
 * the platform rather than overwritten. */
export function writeRouting(
  live: LiveRouting,
  entries: RoutingEntry[],
): Promise<void> {
  return restoreRouting(live, { ...live.value, routingEntries: entries });
}

/** Restores a backed-up routing object (version-checked against the token read just before). */
export function restoreRouting(
  live: LiveRouting,
  value: LiveRouting["value"],
): Promise<void> {
  return upsertSetting(
    ROUTING_SCHEMA_ID,
    live.exists === false ? null : live,
    value,
  );
}
