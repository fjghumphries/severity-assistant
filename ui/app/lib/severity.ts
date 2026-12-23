/**
 * The five `event.severity` levels, one definition. Pure (no UI), so the compiler-side wording, the
 * editors and the charts all read the same names. 1 is the most severe.
 */

export const SEVERITY_LEVELS = ["1", "2", "3", "4", "5"] as const;
export type SeverityLevel = (typeof SEVERITY_LEVELS)[number];

/** The level names alone, without the number. Indexable by any string; unknown levels give undefined. */
export const SEVERITY_NAME: Record<string, string> = {
  "1": "Critical",
  "2": "Major",
  "3": "Minor",
  "4": "Warning",
  "5": "Information",
};

/** "1 Critical", or undefined for a value that is not a level. */
export const severityLabel = (level: string): string | undefined => {
  const name = SEVERITY_NAME[level];
  return name ? `${level} ${name}` : undefined;
};
