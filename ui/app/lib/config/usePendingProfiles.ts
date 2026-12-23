import { useFleetData } from "./FleetData";

/**
 * Which profiles have changes that are not deployed yet (compiled and compared locally against the
 * live pipelines). Empty until the reads finish; it follows a publish. One shared read: see
 * `FleetData.tsx`.
 */
export const usePendingProfiles = (): Set<string> => useFleetData().pending;
