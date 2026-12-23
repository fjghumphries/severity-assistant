import { errorText } from "./errorText";

describe("errorText", () => {
  test("an Error shows its message", () => {
    expect(errorText(new Error("boom"))).toBe("boom");
  });

  test("anything else is stringified", () => {
    expect(errorText("plain")).toBe("plain");
    expect(errorText(42)).toBe("42");
    expect(errorText(undefined)).toBe("undefined");
  });

  test("an SDK error lists the platform's constraint violations", () => {
    const e = Object.assign(new Error("Schema validation failed"), {
      body: {
        error: {
          constraintViolations: [
            { path: "routing.entries[0].matcher", message: "invalid matcher" },
            { message: "too long" },
          ],
        },
      },
    });
    expect(errorText(e)).toBe(
      "Schema validation failed -- routing.entries[0].matcher: invalid matcher; too long",
    );
  });

  test("an SDK error with no violations is just its message", () => {
    const e = Object.assign(new Error("nope"), { body: { error: {} } });
    expect(errorText(e)).toBe("nope");
  });
});
