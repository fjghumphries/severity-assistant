import type { EffectivePermission } from "@dynatrace-sdk/client-classic-environment-v2";

import { accessProblem, interpretAccess, isForbidden } from "./access";

const P = "builtin:openpipeline.davis.events.pipelines";
const R = "builtin:openpipeline.davis.events.routing";
const perm = (
  schemaId: string,
  permission: string,
  granted: "true" | "false" | "condition",
): EffectivePermission => ({
  permission,
  granted,
  context: { schemaId, scope: "environment" },
});

describe("interpretAccess", () => {
  it("reads each grant per schema", () => {
    const a = interpretAccess([
      perm(P, "settings:objects:read", "true"),
      perm(P, "settings:objects:write", "false"),
      perm(R, "settings:objects:read", "condition"),
      perm(R, "settings:objects:write", "true"),
    ]);
    expect(a).toEqual({
      pipelinesRead: "yes",
      pipelinesWrite: "no",
      routingRead: "yes",
      routingWrite: "yes",
    });
  });
  it("says unknown for an answer that is missing", () => {
    expect(interpretAccess([]).pipelinesRead).toBe("unknown");
  });
});

describe("accessProblem", () => {
  const all = {
    pipelinesRead: "yes",
    pipelinesWrite: "yes",
    routingRead: "yes",
    routingWrite: "yes",
  } as const;
  it("is null when everything is allowed or unknown", () => {
    expect(accessProblem(all)).toBeNull();
    expect(
      accessProblem({
        ...all,
        pipelinesRead: "unknown",
        routingWrite: "unknown",
      }),
    ).toBeNull();
  });
  it("puts a read problem before a write problem", () => {
    expect(
      accessProblem({ ...all, pipelinesRead: "no", pipelinesWrite: "no" })
        ?.kind,
    ).toBe("read");
    expect(accessProblem({ ...all, routingRead: "no" })?.kind).toBe(
      "routing-read",
    );
    expect(accessProblem({ ...all, routingWrite: "no" })?.kind).toBe("write");
  });
});

describe("isForbidden", () => {
  it("recognises a 403 and leaves other errors alone", () => {
    expect(
      isForbidden(new Error("Forbidden. No access to any settings.")),
    ).toBe(true);
    expect(isForbidden(new Error("Network timeout"))).toBe(false);
  });
});
