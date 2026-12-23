/**
 * Does a label's value on an event satisfy a rule's condition? Mirrors the pipeline's
 * `matchesValue`, which ignores case (docs/11): a rule on `Stage = Prod` takes events tagged `prod`.
 * A wanted value of "" is "(not set)": it matches only an event that has no value. Used wherever the
 * app evaluates a condition itself (Explain, the impact simulation), so they agree with the pipeline.
 */
export function roleValueMatches(
  have: string | null | undefined,
  want: string | null | undefined,
): boolean {
  const h = have ?? "";
  const w = want ?? "";
  return w === "" ? h === "" : h !== "" && h.toLowerCase() === w.toLowerCase();
}
