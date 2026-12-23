/**
 * Which tenant field each discovery column holds, so discovery follows the labels the user mapped.
 *
 * The discovery rows carry four fixed columns (bu, app, tier, stage), one per built-in label, and
 * one `r_<role id>` column for every other enabled label. The columns come from the registry, never
 * from a fixed list of fields: a label mapped to a different field is read from that field, and a
 * label with no column is reported as "not probed" instead of being treated as empty (an empty
 * column would read as "(not set)" and silently match the wrong events). Pure.
 *
 * Field names go into DQL text, so only plain dotted identifiers are used (`isProbeableField`);
 * any other field gets no column.
 */

import type { RoleRegistry } from "../types/registry";
import {
  ROLE_COLUMNS,
  type LegacyColumn,
  type RoleColumn,
} from "../types/discovery";
import { isProbeableField } from "./dqlFields";

export interface RoleColumnDef {
  /** The label (role id) the column answers for. */
  role: string;
  column: RoleColumn;
  /** The tenant field the column is read from. */
  field: string;
}

const COLUMN_ROLE: Record<LegacyColumn, string> = {
  bu: "business_unit",
  app: "application",
  tier: "tier",
  stage: "stage",
};

/** The fields used when the registry has no entry for a built-in label (the original mapping). */
export const DEFAULT_COLUMN_FIELDS: Record<LegacyColumn, string> = {
  bu: "primary_tags.bu",
  app: "primary_tags.landscape",
  tier: "primary_tags.tier",
  stage: "primary_tags.stage",
};

const EXTRA_ROLE = /^[a-z][a-z0-9_]*$/;

/** The column a label other than the four built-in ones is read into. */
export const extraColumn = (role: string): RoleColumn => `r_${role}`;

/**
 * The four fixed columns, each from its built-in label's mapped field (so a remap is followed),
 * plus any other label mapped to the same field as one of them (it reads that column).
 */
export function slotColumns(
  registry: RoleRegistry | null | undefined,
): RoleColumnDef[] {
  const out: RoleColumnDef[] = [];
  for (const column of ROLE_COLUMNS) {
    const role = COLUMN_ROLE[column];
    const mapped = registry?.roles.find((r) => r.role === role);
    const field = mapped ? mapped.field.trim() : DEFAULT_COLUMN_FIELDS[column];
    if (isProbeableField(field)) out.push({ role, column, field });
  }
  const slots = [...out];
  for (const r of registry?.roles ?? []) {
    if (Object.values(COLUMN_ROLE).includes(r.role)) continue;
    const field = r.field.trim();
    const same = slots.find((d) => d.field === field);
    if (same) out.push({ role: r.role, column: same.column, field });
  }
  return out;
}

/** The fixed columns plus an `r_<role id>` column for every other enabled, probeable label. */
export function discoveryColumns(
  registry: RoleRegistry | null | undefined,
): RoleColumnDef[] {
  const out = slotColumns(registry);
  for (const r of registry?.roles ?? []) {
    if (!r.enabled || !EXTRA_ROLE.test(r.role)) continue;
    if (out.some((d) => d.role === r.role)) continue;
    const field = r.field.trim();
    if (isProbeableField(field))
      out.push({ role: r.role, column: extraColumn(r.role), field });
  }
  return out;
}

/** The column that answers for a label, or undefined when the rows do not carry it. */
export function columnOfRole(
  defs: readonly RoleColumnDef[],
  role: string,
): RoleColumn | undefined {
  return defs.find((d) => d.role === role)?.column;
}

/** One entry per column (aliases share one), in a stable order, for building the query. */
export function uniqueColumns(
  defs: readonly RoleColumnDef[],
): { column: RoleColumn; field: string }[] {
  const seen = new Map<RoleColumn, string>();
  for (const d of defs) if (!seen.has(d.column)) seen.set(d.column, d.field);
  return [...seen.entries()].map(([column, field]) => ({ column, field }));
}
