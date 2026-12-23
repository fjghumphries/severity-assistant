/**
 * Turns anything thrown into text a screen can show. An SDK request error carries the platform's
 * constraint violations in its body ("Schema validation failed" alone says nothing about which
 * field was rejected), so they are appended. Pure.
 */
export function errorText(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  const body = (
    e as {
      body?: {
        error?: {
          constraintViolations?: { path?: string; message?: string }[];
        };
      };
    }
  ).body?.error;
  const violations = (body?.constraintViolations ?? []).map(
    (v) => `${v.path ? `${v.path}: ` : ""}${v.message ?? "invalid"}`,
  );
  return violations.length > 0
    ? `${e.message} -- ${violations.join("; ")}`
    : e.message;
}
