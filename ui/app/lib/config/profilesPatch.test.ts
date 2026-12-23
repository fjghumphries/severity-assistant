import { emptyRegistry } from "../types/registry";
import { newProfile } from "./profiles";
import { applyProfilesPatch, setOrDelete } from "./profilesPatch";

const base = emptyRegistry();
const a = newProfile("A", base);
const b = newProfile("B", { ...base, profiles: [a] });

describe("setOrDelete", () => {
  it("sets a value, and removes the key (not null) for undefined", () => {
    const r = emptyRegistry();
    setOrDelete(r, "defaultProfileName", "X");
    expect(r.defaultProfileName).toBe("X");
    setOrDelete(r, "defaultProfileName", undefined);
    expect("defaultProfileName" in r).toBe(false);
  });
});

describe("applyProfilesPatch", () => {
  it("keeps what is stored when the patch says nothing", () => {
    const stored = {
      ...base,
      catchAllProfileId: a.id,
      defaultProfileName: "First",
      profileOrder: [a.id, b.id],
    };
    const next = applyProfilesPatch(stored, [a, b], {});
    expect(next.catchAllProfileId).toBe(a.id);
    expect(next.defaultProfileName).toBe("First");
    expect(next.profileOrder).toEqual([a.id, b.id]);
  });

  it("sets and clears each optional field", () => {
    const set = applyProfilesPatch(base, [a, b], {
      catchAllProfileId: b.id,
      defaultProfileName: "  Main ",
      defaultProfileRemoved: true,
      profileOrder: [b.id, a.id],
    });
    expect(set.catchAllProfileId).toBe(b.id);
    expect(set.defaultProfileName).toBe("Main");
    expect(set.defaultProfileRemoved).toBe(true);
    expect(set.profileOrder).toEqual([b.id, a.id]);

    const cleared = applyProfilesPatch(set, [a, b], {
      catchAllProfileId: null,
      defaultProfileName: "   ",
      defaultProfileRemoved: false,
      profileOrder: [],
    });
    expect("catchAllProfileId" in cleared).toBe(false);
    expect("defaultProfileName" in cleared).toBe(false);
    expect("defaultProfileRemoved" in cleared).toBe(false);
    expect("profileOrder" in cleared).toBe(false);
  });

  it("writes the first profile's own fields", () => {
    const next = applyProfilesPatch(base, [], {
      firstProfile: {
        routeMatcher: 'matchesValue(sa.optin, "x")',
        defaultSeverity: { mode: "leave" },
        securityContext: { mode: "none" },
      },
    });
    expect(next.routeMatcher).toBe('matchesValue(sa.optin, "x")');
  });

  it("drops order ids and a catch-all that are no longer profiles", () => {
    const next = applyProfilesPatch(
      { ...base, catchAllProfileId: b.id, profileOrder: [a.id, b.id, "gone"] },
      [a],
      {},
    );
    expect(next.profileOrder).toEqual([a.id]);
    expect("catchAllProfileId" in next).toBe(false);
    const none = applyProfilesPatch(
      { ...base, profileOrder: ["gone"] },
      [a],
      {},
    );
    expect("profileOrder" in none).toBe(false);
  });
});
