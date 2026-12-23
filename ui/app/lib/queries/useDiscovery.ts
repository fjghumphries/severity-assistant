import { useMemo } from "react";
import { useDql } from "@dynatrace-sdk/react-hooks";
import { DiscoveryRow, DiscoveryWindow } from "../types/discovery";
import type { RoleRegistry } from "../types/registry";
import { buildDiscoveryQuery } from "./discovery";
import { discoveryColumns } from "./discoveryColumns";

const NO_ROWS: DiscoveryRow[] = [];

/**
 * Runs the single combined discovery query and returns its rows and the columns they carry.
 *
 * Per docs/10-phase0-results.md, this is the only query the app issues for event/role/severity
 * exploration -- everything else (event catalogue, role value pickers, match preview, coverage,
 * severity distribution) is derived from `rows` client-side. Callers should not add further
 * `useDql` calls for picker data; extend the discovery query and derive from `rows` instead.
 */
export function useDiscovery(
  window: DiscoveryWindow = "2h",
  registry?: RoleRegistry | null,
) {
  // The columns follow the labels the user mapped. Until the registry has loaded the original
  // four are read; the query text is unchanged by an unrelated registry edit, so nothing refetches.
  const columns = useMemo(() => discoveryColumns(registry), [registry]);
  const { data } = useDql<DiscoveryRow>(buildDiscoveryQuery(window, columns));

  return { rows: data?.records ?? NO_ROWS, columns };
}
