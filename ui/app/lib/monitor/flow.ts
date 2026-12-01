/**
 * The flow behind the Results Sankey: severity an event arrived with -> what decided it -> the
 * severity it ended with. Pure, from the same rows as everything else on Results (no extra query).
 * Which individual rule matched is not stored on the event, so the middle column is the kind of
 * decision the pipeline recorded in `sa.source`.
 */

import { classify, effectiveSeverity } from "./derive";
import type { MonitorRow } from "./query";

export interface FlowLink {
  source: string;
  target: string;
  value: number;
}

export interface FlowNode {
  id: string;
  label: string;
  /** 0 = arrived as, 1 = decided by, 2 = set to. */
  column: number;
}

export interface SeverityFlow {
  links: FlowLink[];
  nodes: FlowNode[];
  /** Events that went through the app's pipeline; the rest are not part of the flow. */
  events: number;
}

const DECIDED_BY: Record<string, string> = {
  exception: "Exception",
  default: "Rule",
  unmatched: "No rule matched",
};

export function severityFlow(
  rows: MonitorRow[],
  severityLabel: (severity: string | null) => string,
): SeverityFlow {
  const links = new Map<string, FlowLink>();
  const nodes = new Map<string, FlowNode>();
  let events = 0;

  const node = (id: string, label: string, column: number) => {
    if (!nodes.has(id)) nodes.set(id, { id, label, column });
    return id;
  };
  const link = (source: string, target: string, value: number) => {
    const key = `${source}\u0001${target}`;
    const existing = links.get(key);
    if (existing) existing.value += value;
    else links.set(key, { source, target, value });
  };

  for (const r of rows) {
    if (classify(r) === "unprocessed" || r.c <= 0) continue;
    events += r.c;
    const arrived = r["sa.original_severity"] ?? null;
    const set = effectiveSeverity(r);
    const via = r["sa.source"] ?? "unknown";
    const a = node(`in:${arrived ?? "none"}`, severityLabel(arrived), 0);
    const b = node(`by:${via}`, DECIDED_BY[via] ?? via, 1);
    const c = node(`out:${set ?? "none"}`, severityLabel(set), 2);
    link(a, b, r.c);
    link(b, c, r.c);
  }

  return {
    links: [...links.values()],
    nodes: [...nodes.values()].sort(
      (x, y) => x.column - y.column || x.id.localeCompare(y.id),
    ),
    events,
  };
}
