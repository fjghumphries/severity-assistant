import { severityFlow } from "./flow";
import type { MonitorRow } from "./query";

const row = (p: Partial<MonitorRow>): MonitorRow => ({
  t: "2026-11-20T00:00:00Z",
  detector: null,
  "event.name": "e",
  "event.category": null,
  bu: null,
  app: null,
  tier: null,
  stage: null,
  pipeline: null,
  "event.severity": "3",
  "sa.source": "default",
  "sa.original_severity": "5",
  c: 1,
  ...p,
});

const label = (s: string | null) => (s === null ? "Not set" : `S${s}`);

describe("severityFlow", () => {
  it("skips events the app did not process", () => {
    const f = severityFlow([row({ "sa.source": null, c: 9 })], label);
    expect(f.events).toBe(0);
    expect(f.links).toEqual([]);
  });

  it("aggregates arrived -> decided by -> set to", () => {
    const f = severityFlow(
      [
        row({ c: 2 }),
        row({ c: 3 }),
        row({ "sa.source": "exception", "event.severity": "1", c: 4 }),
        row({ "sa.source": "unmatched", "event.severity": "5", c: 1 }),
      ],
      label,
    );
    expect(f.events).toBe(10);
    const v = (s: string, t: string) =>
      f.links.find((l) => l.source === s && l.target === t)?.value;
    expect(v("in:5", "by:default")).toBe(5);
    expect(v("by:default", "out:3")).toBe(5);
    expect(v("in:5", "by:exception")).toBe(4);
    expect(v("by:exception", "out:1")).toBe(4);
    expect(f.nodes.find((n) => n.id === "by:unmatched")?.label).toBe(
      "No rule matched",
    );
  });

  it("uses the proposed severity in observe mode", () => {
    const f = severityFlow(
      [row({ "sa.proposed_severity": "2", "event.severity": "5" })],
      label,
    );
    expect(f.links.some((l) => l.target === "out:2")).toBe(true);
  });

  it("keeps arrived and set severities as separate nodes", () => {
    const f = severityFlow([row({ "sa.original_severity": "3" })], label);
    expect(f.nodes.map((n) => n.id)).toEqual(["in:3", "by:default", "out:3"]);
  });
});
