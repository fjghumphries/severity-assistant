/**
 * The threshold editor's starting points: ready-made DPL patterns for the description formats the
 * tenant's built-in detectors write. Pure data plus the lookups on it; the editor is
 * `pages/rules/ThresholdEditor.tsx`.
 */

/**
 * Seeded from the eight real, working DPL `parse` statements salvaged from the tenant's old
 * pipeline (docs/09-migration-from-existing-pipeline.md, "The one thing worth salvaging"), each
 * adapted to capture into the fixed name the compiler requires (`sa_v`, see
 * `ui/app/lib/compiler/compile.ts`'s `SA_CAPTURE_RE`) instead of the old pipeline's original
 * capture name. `defaultBounds` are the old pipeline's three severity cutoffs (docs/09's table)
 * extended with a sensible fourth boundary below them, since this app's model uses four bounds
 * / five severities where the old pipeline used three plus a `99` sentinel -- purely a starting
 * point loaded into the four number inputs on first pick; the user can change them freely.
 */
interface ThresholdPatternPreset {
  id: string;
  label: string;
  pattern: string;
  sampleDescription: string;
  defaultBounds: [number, number, number, number];
}

export const THRESHOLD_PATTERN_PRESETS: ThresholdPatternPreset[] = [
  {
    id: "error_rate_increased_to",
    label: 'Error rate -- "increased to"',
    pattern: "DATA 'increased to 'INT:sa_v",
    sampleDescription: "Failure rate increased to 42%",
    defaultBounds: [50, 20, 10, 5],
  },
  {
    id: "error_rate_increase_of_errors_to",
    label: 'Error rate -- "increase of errors to"',
    pattern: "DATA 'increase of errors to 'INT:sa_v",
    sampleDescription: "Detected an increase of errors to 42%",
    defaultBounds: [50, 20, 10, 5],
  },
  {
    id: "error_rate_js_errors",
    label: "Error rate -- JavaScript errors",
    pattern: "DATA 'unexpected increase of JavaScript errors to 'INT:sa_v",
    sampleDescription:
      "Detected an unexpected increase of JavaScript errors to 42%",
    defaultBounds: [50, 20, 10, 5],
  },
  {
    id: "error_rate_crash_rate",
    label: "Error rate -- crash rate",
    pattern: "DATA 'increase of crash rate to 'INT:sa_v",
    sampleDescription: "Detected an increase of crash rate to 42%",
    defaultBounds: [50, 20, 10, 5],
  },
  {
    id: "error_rate_error_rate_to",
    label: 'Error rate -- "increase of error rate to"',
    pattern: "DATA 'increase of error rate to 'INT:sa_v",
    sampleDescription: "Detected an increase of error rate to 42%",
    defaultBounds: [50, 20, 10, 5],
  },
  {
    id: "disk_cpu_usage",
    label: 'Disk / CPU usage -- "larger than"',
    pattern: "DATA 'larger than 'INT:sa_v",
    sampleDescription: "CPU usage is larger than 92%",
    defaultBounds: [95, 90, 80, 70],
  },
  {
    id: "memory_saturation",
    label: "Memory saturation",
    pattern: "DATA 'Memory saturation\\n- 'INT:sa_v",
    sampleDescription: "Memory saturation\n- 92%",
    defaultBounds: [95, 90, 80, 70],
  },
  {
    id: "slowdown_pct",
    label: "Slowdown %",
    pattern: "DATA ') by 'INT:sa_v",
    sampleDescription: "Response time degraded (slower) by 120%",
    defaultBounds: [500, 200, 50, 20],
  },
];

/** Sentinel Select option value for "write your own DPL", distinct from every real preset id. */
export const CUSTOM_PATTERN_ID = "__custom__";

/** Reverse-matches a stored `parse_pattern` back to a preset id for the editor's Select --
 * verbatim match only, falling back to "Custom" (with the raw pattern shown) otherwise. */
export function findPresetForPattern(pattern: string | null): string {
  if (!pattern) return CUSTOM_PATTERN_ID;
  const found = THRESHOLD_PATTERN_PRESETS.find((p) => p.pattern === pattern);
  return found ? found.id : CUSTOM_PATTERN_ID;
}

export const presetById = (id: string): ThresholdPatternPreset | undefined =>
  THRESHOLD_PATTERN_PRESETS.find((p) => p.id === id);
