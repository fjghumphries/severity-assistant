import { resetBlockedMessage, resetMessage } from "./resetMessage";

const outcome = (o: Partial<Parameters<typeof resetMessage>[0]>) => ({
  deleted: [],
  cleared: [],
  failed: [],
  ...o,
});

describe("resetMessage", () => {
  it("reports failures with the counts and the first reason", () => {
    const m = resetMessage(
      outcome({
        deleted: ["a"],
        cleared: ["b"],
        failed: [{ key: "c", message: "403" }],
      }),
      [],
    );
    expect(m).toEqual({
      ok: false,
      text: "Reset incomplete: 1 of 3 settings could not be removed (403).",
    });
  });

  it("explains the missing delete permission when keys were only emptied", () => {
    const m = resetMessage(outcome({ cleared: ["a"] }), ["P"]);
    expect(m.ok).toBe(true);
    expect(m.text).toContain("state:app-states:delete");
  });

  it("mentions removed pipelines, singular and plural", () => {
    expect(resetMessage(outcome({ deleted: ["a"] }), []).text).toBe(
      "Every setting and rule set has been deleted. Reload the app to start fresh.",
    );
    expect(resetMessage(outcome({ deleted: ["a"] }), ["P"]).text).toContain(
      ", and 1 pipeline and its route removed from the tenant.",
    );
    expect(
      resetMessage(outcome({ deleted: ["a"] }), ["P", "Q"]).text,
    ).toContain(", and 2 pipelines and their routes removed from the tenant.");
  });
});

describe("resetBlockedMessage", () => {
  it("lists what was already removed", () => {
    expect(resetBlockedMessage("P", "boom", ["A"]).text).toContain(
      'Uninstalling "P" failed: boom. Already removed: A.',
    );
    expect(resetBlockedMessage("P", "boom", []).text).toContain(
      "Nothing was removed.",
    );
  });
});
