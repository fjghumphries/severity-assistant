import type { RoleDefinition } from "../types/registry";

/** A new, empty label for the user to name and map. Its stored id is unique even after earlier
 * labels were removed (`custom_<length>` alone could repeat one that is still there). */
export function newCustomRole(existing: RoleDefinition[]): RoleDefinition {
  const taken = new Set(existing.map((r) => r.role));
  let n = existing.length + 1;
  while (taken.has(`custom_${n}`)) n += 1;
  return {
    role: `custom_${n}`,
    label: "",
    field: "",
    cardinality: "single",
    enabled: false,
  };
}
