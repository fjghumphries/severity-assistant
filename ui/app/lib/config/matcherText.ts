/**
 * A route matcher in plain English, for tables and headers: `matchesValue(primary_tags.bu, "trading")`
 * reads "Business Unit is trading". Pure. It understands the functions the app allows in a matcher
 * (`matchesValue`, `matchesPhrase`, `isNull`, `isNotNull`), comparisons, and `and` / `or` / `not` with
 * parentheses; anything it cannot read returns null so the caller shows the raw matcher instead.
 */

import { isAllEvents } from "./matcherPresets";

export interface FieldLabels {
  /** Tenant field (e.g. "primary_tags.bu") -> the label the app calls it (e.g. "Business Unit"). */
  [field: string]: string;
}

const WELL_KNOWN: FieldLabels = {
  "event.name": "Event name",
  "event.category": "Event category",
  "event.kind": "Event kind",
  "dt.davis.is_merging_allowed": "Merging allowed",
};

export type Tok =
  | { t: "id"; v: string }
  | { t: "str"; v: string }
  | { t: "num"; v: string }
  | { t: "op"; v: string };

export function tokenize(src: string): Tok[] | null {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      let v = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < src.length) j++;
        v += src[j];
        j++;
      }
      if (j >= src.length) return null;
      out.push({ t: "str", v });
      i = j + 1;
    } else if (/[A-Za-z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_.-]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j) });
      i = j;
    } else if (/[0-9]/.test(c)) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      out.push({ t: "num", v: src.slice(i, j) });
      i = j;
    } else if (src.startsWith("==", i) || src.startsWith("!=", i)) {
      out.push({ t: "op", v: src.slice(i, i + 2) });
      i += 2;
    } else if ("(),".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
    } else {
      return null;
    }
  }
  return out;
}

/** Plain English for a matcher, or null when it is not one this can read. */
export function describeMatcher(
  matcher: string,
  labels: FieldLabels = {},
): string | null {
  const text = matcher.trim();
  if (text === "") return null;
  if (isAllEvents(text)) return "Every event";
  const toks = tokenize(text);
  if (!toks) return null;
  let pos = 0;
  const peek = () => toks[pos];
  const isOp = (v: string) => peek()?.t === "op" && peek()?.v === v;
  const isWord = (v: string) =>
    peek()?.t === "id" && (peek() as { v: string }).v.toLowerCase() === v;
  const nameOf = (field: string) => labels[field] ?? WELL_KNOWN[field] ?? field;

  // Each parse function returns [text, isCompound] so a compound inside a larger one gets brackets.
  type R = { s: string; compound: boolean } | null;

  const value = (): string | null => {
    const tk = toks[pos];
    if (!tk || (tk.t !== "str" && tk.t !== "num" && tk.t !== "id")) return null;
    pos++;
    return tk.v;
  };
  const isPattern = (v: string) => v.includes("*");
  const phrase = (verbOne: string, verbPattern: string, vals: string[]) =>
    vals.length === 1
      ? `${isPattern(vals[0]) ? verbPattern : verbOne} ${vals[0]}`
      : `${verbOne} ${vals.join(" or ")}`;

  const primary = (): R => {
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
      if (fn === "isnull" && args.length === 1)
        return { s: `${nameOf(args[0])} is not set`, compound: false };
      if (fn === "isnotnull" && args.length === 1)
        return { s: `${nameOf(args[0])} is set`, compound: false };
      if (fn === "matchesvalue" && args.length >= 2)
        return {
          s: `${nameOf(args[0])} ${phrase("is", "matches", args.slice(1))}`,
          compound: false,
        };
      if (fn === "matchesphrase" && args.length >= 2)
        return {
          s: `${nameOf(args[0])} contains ${args.slice(1).join(" or ")}`,
          compound: false,
        };
      return null;
    }
    // field == "value" or field != "value"
    if (peek()?.t === "op" && (isOp("==") || isOp("!="))) {
      const neg = isOp("!=");
      pos++;
      const v = value();
      if (v === null) return null;
      return {
        s: `${nameOf(name)} ${neg ? "is not" : "is"} ${v}`,
        compound: false,
      };
    }
    return null;
  };

  const notExpr = (): R => {
    if (isWord("not")) {
      pos++;
      const inner = primary();
      if (!inner) return null;
      return {
        s: `not (${inner.s})`,
        compound: false,
      };
    }
    return primary();
  };

  const join = (parts: NonNullable<R>[], word: string): R =>
    parts.length === 1
      ? parts[0]
      : {
          s: parts
            .map((p) => (p.compound ? `(${p.s})` : p.s))
            .join(` ${word} `),
          compound: true,
        };

  const andExpr = (): R => {
    const parts: NonNullable<R>[] = [];
    const first = notExpr();
    if (!first) return null;
    parts.push(first);
    while (isWord("and")) {
      pos++;
      const next = notExpr();
      if (!next) return null;
      parts.push(next);
    }
    return join(parts, "and");
  };

  function orExpr(): R {
    const parts: NonNullable<R>[] = [];
    const first = andExpr();
    if (!first) return null;
    parts.push(first);
    while (isWord("or")) {
      pos++;
      const next = andExpr();
      if (!next) return null;
      parts.push(next);
    }
    return join(parts, "or");
  }

  const result = orExpr();
  if (!result || pos !== toks.length) return null;
  return result.s;
}

/** Field -> label for the enabled labels of a registry, for `describeMatcher`. */
export function labelsFromRoles(
  roles: { field: string; label: string; enabled: boolean }[],
): FieldLabels {
  const out: FieldLabels = {};
  for (const r of roles)
    if (r.enabled && r.field.trim() !== "" && r.label.trim() !== "")
      out[r.field.trim()] = r.label.trim();
  return out;
}
