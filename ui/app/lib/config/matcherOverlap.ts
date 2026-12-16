/**
 * Do two profiles' route matchers fit the same event? Routing is first-match-wins, so where they do,
 * the profile whose route is higher takes the event and the other never sees it. This reads each
 * matcher (the same small language `matcherText.ts` reads), works it into alternatives of "this and
 * that" conditions, and looks for a contradiction between every pair of alternatives. It only
 * answers "disjoint" when it is sure; anything it cannot read or decide is "may overlap". Pure.
 *
 * Disjointness between two different values of one field is only certain for a field that holds a
 * single value (the app's labels, `event.name`); an array-valued field can hold both.
 */

import { tokenize, type Tok } from "./matcherText";

type Lit =
  | { kind: "in"; field: string; values: string[]; neg: boolean }
  | { kind: "phrase"; field: string; values: string[]; neg: boolean }
  | { kind: "null"; field: string; neg: boolean };

type Node =
  | { k: "true" }
  | { k: "false" }
  | { k: "lit"; lit: Lit }
  | { k: "and" | "or"; items: Node[] }
  | { k: "not"; item: Node };

/** Fields that always hold one value per event. Labels the user maps are added by the caller. */
const WELL_KNOWN_SINGLE = [
  "event.name",
  "event.category",
  "event.kind",
  "event.type",
];

/** The fields known to hold a single value: well-known event fields plus the enabled, single-value
 * labels' fields. */
export function singleValuedFieldsOf(
  roles: {
    field: string;
    enabled: boolean;
    cardinality: "single" | "multi";
  }[],
): Set<string> {
  const out = new Set(WELL_KNOWN_SINGLE);
  for (const r of roles)
    if (r.enabled && r.cardinality === "single" && r.field.trim() !== "")
      out.add(r.field.trim());
  return out;
}

// --- parsing -------------------------------------------------------------------------------

function parse(text: string): Node | null {
  const src = text.trim();
  if (src === "") return null;
  const toks = tokenize(src);
  if (!toks) return null;
  let pos = 0;
  const peek = (): Tok | undefined => toks[pos];
  const isOp = (v: string) => peek()?.t === "op" && peek()?.v === v;
  const isWord = (v: string) =>
    peek()?.t === "id" && (peek() as { v: string }).v.toLowerCase() === v;
  const value = (): string | null => {
    const tk = toks[pos];
    if (!tk || (tk.t !== "str" && tk.t !== "num" && tk.t !== "id")) return null;
    pos++;
    return tk.v;
  };

  function primary(): Node | null {
    if (isOp("(")) {
      pos++;
      const inner = orExpr();
      if (!inner || !isOp(")")) return null;
      pos++;
      return inner;
    }
    const tk = peek();
    if (tk?.t !== "id") return null;
    pos++;
    const name = tk.v;
    if (isOp("(")) {
      pos++;
      const args: string[] = [];
      while (!isOp(")")) {
        const v = value();
        if (v === null) return null;
        args.push(v);
        if (isOp(",")) pos++;
        else if (!isOp(")")) return null;
      }
      pos++;
      const fn = name.toLowerCase();
      const field = args[0];
      if (fn === "isnull" && args.length === 1)
        return { k: "lit", lit: { kind: "null", field, neg: false } };
      if (fn === "isnotnull" && args.length === 1)
        return { k: "lit", lit: { kind: "null", field, neg: true } };
      if (fn === "matchesvalue" && args.length >= 2)
        return {
          k: "lit",
          lit: {
            kind: "in",
            field,
            values: args.slice(1).map((v) => v.toLowerCase()),
            neg: false,
          },
        };
      if (fn === "matchesphrase" && args.length >= 2)
        return {
          k: "lit",
          lit: {
            kind: "phrase",
            field,
            values: args.slice(1).map((v) => v.toLowerCase()),
            neg: false,
          },
        };
      return null;
    }
    if (isOp("==") || isOp("!=")) {
      const neg = isOp("!=");
      pos++;
      const v = value();
      if (v === null) return null;
      return {
        k: "lit",
        lit: { kind: "in", field: name, values: [v.toLowerCase()], neg },
      };
    }
    const word = name.toLowerCase();
    if (word === "true") return { k: "true" };
    if (word === "false") return { k: "false" };
    return null;
  }

  function notExpr(): Node | null {
    if (isWord("not")) {
      pos++;
      const inner = notExpr();
      return inner ? { k: "not", item: inner } : null;
    }
    return primary();
  }

  function chain(next: () => Node | null, word: "and" | "or"): Node | null {
    const first = next();
    if (!first) return null;
    const items = [first];
    while (isWord(word)) {
      pos++;
      const n = next();
      if (!n) return null;
      items.push(n);
    }
    return items.length === 1 ? first : { k: word, items };
  }
  const andExpr = () => chain(notExpr, "and");
  function orExpr(): Node | null {
    return chain(andExpr, "or");
  }

  const result = orExpr();
  return result && pos === toks.length ? result : null;
}

// --- alternatives (disjunctive normal form) ----------------------------------------------------

type Conj = Lit[];
const MAX_ALTERNATIVES = 64;

const flip = (l: Lit): Lit => ({ ...l, neg: !l.neg });

/** The matcher as a list of alternatives, each a list of conditions that all hold; `null` when it
 * grows past a size the pairwise check is meant for. */
function dnf(node: Node, negate: boolean): Conj[] | null {
  switch (node.k) {
    case "true":
      return negate ? [] : [[]];
    case "false":
      return negate ? [[]] : [];
    case "lit":
      return [[negate ? flip(node.lit) : node.lit]];
    case "not":
      return dnf(node.item, !negate);
    case "and":
    case "or": {
      const asOr = (node.k === "or") !== negate;
      const parts: Conj[][] = [];
      for (const item of node.items) {
        const d = dnf(item, negate);
        if (d === null) return null;
        parts.push(d);
      }
      if (asOr) {
        const out = parts.flat();
        return out.length > MAX_ALTERNATIVES ? null : out;
      }
      let out: Conj[] = [[]];
      for (const part of parts) {
        const next: Conj[] = [];
        for (const a of out) for (const b of part) next.push([...a, ...b]);
        if (next.length > MAX_ALTERNATIVES) return null;
        out = next;
      }
      return out;
    }
  }
}

// --- patterns (matchesValue values, `*` is a wildcard, case already folded) --------------------

/** True when some string matches both patterns. */
export function patternsIntersect(a: string, b: string): boolean {
  const memo = new Map<number, boolean>();
  const go = (i: number, j: number): boolean => {
    const key = i * (b.length + 1) + j;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let r: boolean;
    if (i === a.length && j === b.length) r = true;
    else if (i < a.length && a[i] === "*")
      r = go(i + 1, j) || (j < b.length && go(i, j + 1));
    else if (j < b.length && b[j] === "*")
      r = go(i, j + 1) || (i < a.length && go(i + 1, j));
    else if (i < a.length && j < b.length)
      r = a[i] === b[j] && go(i + 1, j + 1);
    else r = false;
    memo.set(key, r);
    return r;
  };
  return go(0, 0);
}

/** True when every string matching `inner` also matches `outer`. `inner`'s own wildcards are read
 * as plain characters, which only ever says "no" for a pair that would be a yes. */
export function patternWithin(inner: string, outer: string): boolean {
  const memo = new Map<number, boolean>();
  const go = (i: number, j: number): boolean => {
    const key = i * (inner.length + 1) + j;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let r: boolean;
    if (j === outer.length) r = i === inner.length;
    else if (outer[j] === "*")
      r = go(i, j + 1) || (i < inner.length && go(i + 1, j));
    else r = i < inner.length && inner[i] === outer[j] && go(i + 1, j + 1);
    memo.set(key, r);
    return r;
  };
  return go(0, 0);
}

const anyWithin = (inner: string, outer: string[]) =>
  outer.some((o) => patternWithin(inner, o));

// --- pairs of alternatives -----------------------------------------------------------------

/** True when no event can satisfy both alternatives together (sure; false when unsure). */
function conjDisjoint(a: Conj, b: Conj, single: ReadonlySet<string>): boolean {
  const all = [...a, ...b];
  const fields = new Set(all.map((l) => l.field));
  for (const field of fields) {
    const lits = all.filter((l) => l.field === field);
    const posIn = lits.filter(
      (l): l is Extract<Lit, { kind: "in" }> => l.kind === "in" && !l.neg,
    );
    const negIn = lits.filter(
      (l): l is Extract<Lit, { kind: "in" }> => l.kind === "in" && l.neg,
    );
    const posPhrase = lits.some((l) => l.kind === "phrase" && !l.neg);
    const isNull = lits.some((l) => l.kind === "null" && !l.neg);
    const notNull = lits.some((l) => l.kind === "null" && l.neg);
    if (isNull && (notNull || posIn.length > 0 || posPhrase)) return true;
    // Required to hold a value that a "not" excludes entirely.
    for (const p of posIn)
      for (const n of negIn)
        if (p.values.every((v) => anyWithin(v, n.values))) return true;
    // Two required values that cannot both be the one value of a single-valued field.
    if (single.has(field))
      for (let i = 0; i < posIn.length; i += 1)
        for (let j = i + 1; j < posIn.length; j += 1) {
          const meets = posIn[i].values.some((x) =>
            posIn[j].values.some((y) => patternsIntersect(x, y)),
          );
          if (!meets) return true;
        }
  }
  return false;
}

/** True when `c` holds, `d` holds too: every condition of `d` follows from one of `c`. */
function conjImplies(c: Conj, d: Conj, single: ReadonlySet<string>): boolean {
  return d.every((want) => {
    const same = c.filter((l) => l.field === want.field);
    if (want.kind === "null") {
      return same.some((l) =>
        want.neg
          ? (l.kind === "null" && l.neg) ||
            ((l.kind === "in" || l.kind === "phrase") && !l.neg)
          : l.kind === "null" && !l.neg,
      );
    }
    if (want.kind === "phrase") {
      return (
        !want.neg &&
        same.some(
          (l) =>
            l.kind === "phrase" &&
            !l.neg &&
            l.values.every((v) => want.values.includes(v)),
        )
      );
    }
    // want.kind === "in"
    if (!want.neg) {
      return same.some(
        (l) =>
          l.kind === "in" &&
          !l.neg &&
          l.values.every((v) => anyWithin(v, want.values)),
      );
    }
    return same.some(
      (l) =>
        l.kind === "in" &&
        ((l.neg && want.values.every((v) => anyWithin(v, l.values))) ||
          (!l.neg &&
            single.has(l.field) &&
            l.values.every(
              (v) => !want.values.some((w) => patternsIntersect(v, w)),
            ))),
    );
  });
}

// --- public ------------------------------------------------------------------------------------

export interface OverlapProfile {
  id: string;
  name: string;
  matcher: string;
}

export interface OverlapFinding {
  /** Higher in the profile order: takes the event where both match. */
  earlier: OverlapProfile;
  later: OverlapProfile;
  /** `shadowed`: everything `later` matches, `earlier` matches too, so `later` gets nothing.
   * `may-overlap`: they can match the same events. */
  kind: "shadowed" | "may-overlap";
  /** False when a matcher could not be read or compared, so "may overlap" is a guess. */
  analysed: boolean;
}

/** The overlaps among profiles listed in route order (the catch-all excluded: it overlaps every
 * profile by design). Profiles with no matcher yet are skipped. */
export function findOverlaps(
  profiles: OverlapProfile[],
  singleValuedFields: ReadonlySet<string>,
): OverlapFinding[] {
  const listed = profiles.filter((p) => p.matcher.trim() !== "");
  const alternatives = listed.map((p) => {
    const node = parse(p.matcher);
    return node ? dnf(node, false) : null;
  });
  const out: OverlapFinding[] = [];
  for (let i = 0; i < listed.length; i += 1) {
    for (let j = i + 1; j < listed.length; j += 1) {
      const e = alternatives[i];
      const l = alternatives[j];
      const base = { earlier: listed[i], later: listed[j] };
      if (e === null || l === null) {
        out.push({ ...base, kind: "may-overlap", analysed: false });
        continue;
      }
      const disjoint = e.every((ce) =>
        l.every((cl) => conjDisjoint(ce, cl, singleValuedFields)),
      );
      if (disjoint) continue;
      const shadowed =
        l.length > 0 &&
        l.every((cl) =>
          e.some((ce) => conjImplies(cl, ce, singleValuedFields)),
        );
      out.push({
        ...base,
        kind: shadowed ? "shadowed" : "may-overlap",
        analysed: true,
      });
    }
  }
  return out;
}

/** One sentence for a finding, naming which profile wins. */
export function describeOverlap(f: OverlapFinding): string {
  const e = `"${f.earlier.name}"`;
  const l = `"${f.later.name}"`;
  if (f.kind === "shadowed")
    return `${l} gets no events: ${e} comes first and takes everything ${l} matches. Move ${l} up, or narrow ${e}.`;
  if (!f.analysed)
    return `${e} and ${l} may match the same events (a matcher is too complex to compare). ${e} is first, so where both match it takes the event.`;
  return `${e} and ${l} may match the same events. ${e} is first, so it takes them and ${l} only gets the rest.`;
}
