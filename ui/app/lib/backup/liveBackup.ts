import { PIPELINES_SCHEMA_ID, ROUTING_SCHEMA_ID } from "../deploy/pipelineApi";
import { downloadBackup, makeBackup } from "./backupFile";

/** Saves the live pipeline object to the user's computer, as read just before a write. */
export function downloadPipelineBackup(live: {
  objectId: string;
  value: unknown;
}): void {
  downloadBackup(makeBackup("pipeline", PIPELINES_SCHEMA_ID, live));
}

/** Saves the live routing object to the user's computer, as read just before a write. */
export function downloadRoutingBackup(live: {
  objectId: string;
  value: unknown;
}): void {
  downloadBackup(makeBackup("routing", ROUTING_SCHEMA_ID, live));
}
