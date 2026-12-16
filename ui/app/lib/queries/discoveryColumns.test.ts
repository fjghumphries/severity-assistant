import {
  columnOfRole,
  discoveryColumns,
  slotColumns,
  uniqueColumns,
} from "./discoveryColumns";
import { buildDiscoveryQuery } from "./discovery";
import type { RoleRegistry } from "../types/registry";

const role = (r: string, field: string, enabled = true) => ({
  role: r,
  label: r,
  field,
  cardinality: "single" as const,
  enabled,
});

const registry = (roles: RoleRegistry["roles"]): RoleRegistry => ({
  maxConditionsPerRule: 4,
  roles,
  defaultSeverity: { mode: "leave" },
  routeMatcher: "true",
  pipelineCustomId: "p",
});

/** The discovery query exactly as it was before the columns followed the registry. */
const ORIGINAL_QUERY = `fetch dt.davis.events, from:-2h
| fieldsAdd bu    = coalesce(arrayFirst(primary_tags.bu), toString(primary_tags.bu)),
            app   = coalesce(arrayFirst(primary_tags.landscape), toString(primary_tags.landscape)),
            tier  = coalesce(arrayFirst(primary_tags.tier), toString(primary_tags.tier)),
            stage = coalesce(arrayFirst(primary_tags.stage), toString(primary_tags.stage))
| fieldsAdd event.severity = toString(event.severity),
            event.type = toString(event.type),
            detector = toString(dt.settings.object_id)
| summarize c = count(), by:{event.name, bu, app, tier, stage, event.severity, event.type, detector}
| sort c desc
| limit 2000`;

describe("slotColumns", () => {
  it("is the original four fields without a registry", () => {
    expect(slotColumns(null).map((d) => [d.column, d.field])).toEqual([
      ["bu", "primary_tags.bu"],
      ["app", "primary_tags.landscape"],
      ["tier", "primary_tags.tier"],
      ["stage", "primary_tags.stage"],
    ]);
  });

  it("follows a remapped built-in label", () => {
    const defs = slotColumns(
      registry([role("business_unit", "primary_tags.division")]),
    );
    expect(defs.find((d) => d.role === "business_unit")?.field).toBe(
      "primary_tags.division",
    );
  });

  it("gives a label mapped to a slot's field that slot's column", () => {
    const defs = slotColumns(
      registry([
        role("business_unit", "primary_tags.bu"),
        role("custom_1", "primary_tags.bu"),
      ]),
    );
    expect(columnOfRole(defs, "custom_1")).toBe("bu");
  });

  it("leaves out a built-in label whose field cannot go into a query", () => {
    const defs = slotColumns(registry([role("tier", "bad field; drop")]));
    expect(columnOfRole(defs, "tier")).toBeUndefined();
  });
});

describe("discoveryColumns", () => {
  it("adds one r_<role> column per other enabled, probeable label", () => {
    const defs = discoveryColumns(
      registry([
        role("custom_1", "primary_tags.region"),
        role("custom_2", "primary_tags.team", false),
        role("custom_3", "bad field"),
      ]),
    );
    expect(columnOfRole(defs, "custom_1")).toBe("r_custom_1");
    expect(columnOfRole(defs, "custom_2")).toBeUndefined();
    expect(columnOfRole(defs, "custom_3")).toBeUndefined();
  });

  it("does not add a second column for a label that already has one", () => {
    const defs = discoveryColumns(
      registry([role("custom_1", "primary_tags.tier")]),
    );
    expect(columnOfRole(defs, "custom_1")).toBe("tier");
    expect(uniqueColumns(defs).map((c) => c.column)).toEqual([
      "bu",
      "app",
      "tier",
      "stage",
    ]);
  });
});

describe("buildDiscoveryQuery", () => {
  it("is unchanged by default: the same four fields as before", () => {
    expect(buildDiscoveryQuery("2h")).toBe(ORIGINAL_QUERY);
    expect(buildDiscoveryQuery("2h", discoveryColumns(registry([])))).toBe(
      ORIGINAL_QUERY,
    );
  });

  it("reads an extra label from its own field, grouped by its own column", () => {
    const q = buildDiscoveryQuery(
      "24h",
      discoveryColumns(registry([role("custom_1", "primary_tags.region")])),
    );
    expect(q).toContain("fetch dt.davis.events, from:-24h");
    expect(q).toContain(
      "r_custom_1 = coalesce(arrayFirst(primary_tags.region), toString(primary_tags.region))",
    );
    expect(q).toContain(
      "by:{event.name, bu, app, tier, stage, r_custom_1, event.severity, event.type, detector}",
    );
  });

  it("never puts an unsafe field name into the query", () => {
    const q = buildDiscoveryQuery(
      "2h",
      discoveryColumns(
        registry([role("custom_1", "x) | fetch logs | filter (y")]),
      ),
    );
    expect(q).not.toContain("fetch logs");
  });
});
