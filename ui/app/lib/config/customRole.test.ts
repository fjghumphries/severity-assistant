import type { RoleDefinition } from "../types/registry";
import { newCustomRole } from "./customRole";

const role = (id: string): RoleDefinition => ({
  role: id,
  label: id,
  field: "x",
  cardinality: "single",
  enabled: true,
});

describe("newCustomRole", () => {
  it("starts empty and switched off", () => {
    const r = newCustomRole([]);
    expect(r).toMatchObject({ label: "", field: "", enabled: false });
  });
  it("never reuses an id that is still in the list", () => {
    const r = newCustomRole([role("business_unit"), role("custom_2")]);
    expect(r.role).not.toBe("custom_2");
    expect(r.role).toBe("custom_3");
  });
});
