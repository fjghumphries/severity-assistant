/**
 * Building blocks for DQL text that names a tenant field. Pure.
 *
 * Field names go into DQL text, so only plain dotted identifiers are accepted
 * (`isProbeableField`); anything else is reported as unavailable instead of being quoted into a query.
 */

const FIELD_RE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

export const isProbeableField = (field: string): boolean =>
  FIELD_RE.test(field.trim());

/**
 * Tag fields arrive as a plain string or a one-element array, and `toString(array("bu1"))` is the
 * literal `["bu1"]`: take the first element, else the string (docs/11). Mandatory wherever a tag
 * value is read in a query, not stylistic.
 */
export const tagValueExpr = (field: string): string =>
  `coalesce(arrayFirst(${field}), toString(${field}))`;
