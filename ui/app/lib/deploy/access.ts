import { errorText } from "../errorText";
import { PIPELINES_SCHEMA_ID, ROUTING_SCHEMA_ID } from "./pipelineApi";
import {
  settingsObjectsClient,
  type EffectivePermission,
} from "@dynatrace-sdk/client-classic-environment-v2";

/**
 * What the signed-in user may do with the two OpenPipeline settings schemas the app manages.
 *
 * Why this exists: the Settings API answers a missing READ grant with an empty list, not an error,
 * so a user who cannot read the pipelines schema sees every profile as "Not deployed" even when
 * colleagues deployed it. The app therefore asks the platform what the user is allowed to do
 * (`resolveEffectivePermissions`) and says so, instead of guessing from what it read or from what a
 * failed write did.
 */
export type Access = "yes" | "no" | "unknown";

export interface SettingsAccess {
  pipelinesRead: Access;
  pipelinesWrite: Access;
  routingRead: Access;
  routingWrite: Access;
}

const PIPELINES = PIPELINES_SCHEMA_ID;
const ROUTING = ROUTING_SCHEMA_ID;
const READ = "settings:objects:read";
const WRITE = "settings:objects:write";

export const UNKNOWN_ACCESS: SettingsAccess = {
  pipelinesRead: "unknown",
  pipelinesWrite: "unknown",
  routingRead: "unknown",
  routingWrite: "unknown",
};

const NO_ACCESS: SettingsAccess = {
  pipelinesRead: "no",
  pipelinesWrite: "no",
  routingRead: "no",
  routingWrite: "no",
};

const WANTED = [
  { schemaId: PIPELINES, permission: READ },
  { schemaId: PIPELINES, permission: WRITE },
  { schemaId: ROUTING, permission: READ },
  { schemaId: ROUTING, permission: WRITE },
];

/** Turns the platform's answer into one verdict per question. A grant that depends on a condition
 * counts as allowed (the question already names the schema); a missing answer is "unknown". */
export function interpretAccess(list: EffectivePermission[]): SettingsAccess {
  const verdict = (schemaId: string, permission: string): Access => {
    const hit = list.find(
      (p) => p.permission === permission && p.context?.schemaId === schemaId,
    );
    if (!hit) return "unknown";
    return hit.granted === "false" ? "no" : "yes";
  };
  return {
    pipelinesRead: verdict(PIPELINES, READ),
    pipelinesWrite: verdict(PIPELINES, WRITE),
    routingRead: verdict(ROUTING, READ),
    routingWrite: verdict(ROUTING, WRITE),
  };
}

/** True when the failure says the user has no settings access at all (HTTP 403). */
export function isForbidden(e: unknown): boolean {
  const message = errorText(e);
  return /\b403\b|forbidden|not allowed|no access/i.test(message);
}

/** Asks the platform. A 403 (no settings access at all) is a clear "no"; any other failure is
 * "unknown", which the app treats as "do not claim anything". */
export async function fetchSettingsAccess(): Promise<SettingsAccess> {
  try {
    const list = await settingsObjectsClient.resolveEffectivePermissions({
      body: {
        permissions: WANTED.map((w) => ({
          context: { schemaId: w.schemaId, scope: "environment" },
          permission: w.permission,
        })),
      },
    });
    return interpretAccess(list);
  } catch (e) {
    return isForbidden(e) ? NO_ACCESS : UNKNOWN_ACCESS;
  }
}

/** The sentence the Pipeline screen shows when the user cannot read or write. */
export function accessProblem(a: SettingsAccess): {
  kind: "read" | "routing-read" | "write";
  text: string;
} | null {
  if (a.pipelinesRead === "no")
    return {
      kind: "read",
      text: "Your user is not allowed to read the OpenPipeline pipelines settings, so the app cannot tell what is deployed. Other users may have deployed it already. Ask an admin for settings:objects:read on builtin:openpipeline.davis.events.pipelines and builtin:openpipeline.davis.events.routing (see the README policy).",
    };
  if (a.routingRead === "no")
    return {
      kind: "routing-read",
      text: "Your user is not allowed to read the OpenPipeline routing settings, so the app cannot tell whether events are routed. Ask an admin for settings:objects:read on builtin:openpipeline.davis.events.routing.",
    };
  if (a.pipelinesWrite === "no" || a.routingWrite === "no")
    return {
      kind: "write",
      text: "Your user can look but not change: publishing, routing, restoring and uninstalling need settings:objects:write on builtin:openpipeline.davis.events.pipelines and builtin:openpipeline.davis.events.routing. What you see here is the real state; ask an admin to publish.",
    };
  return null;
}
