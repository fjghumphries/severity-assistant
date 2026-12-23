import Colors from "@dynatrace/strato-design-tokens/colors";

/** What a number means, so colour carries information rather than decoration: a count of zero is
 * never "bad", and only a figure that actually calls for attention is coloured. */
export type StatTone = "neutral" | "good" | "warn" | "bad";

export const TONE_COLOR: Record<StatTone, string | undefined> = {
  neutral: undefined,
  good: Colors.Text.Success.Default,
  warn: Colors.Text.Warning.Default,
  bad: Colors.Text.Critical.Default,
};
