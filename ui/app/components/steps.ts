/** The four steps of the flow, in order. One definition for the header tabs and Help. */

/** The steps whose state is shown in the context strip (see `FlowStatus`). */
export type StepKey = "rules" | "pipeline";

export const STEPS: {
  n: number;
  title: string;
  path: string;
  blurb: string;
}[] = [
  {
    n: 1,
    title: "Profiles",
    path: "/profiles",
    blurb:
      "Pick the profile to work on, or create one for a team that needs its own severities.",
  },
  {
    n: 2,
    title: "Rules",
    path: "/rules",
    blurb: "Set a rule per event, then exceptions where a team differs.",
  },
  {
    n: 3,
    title: "Pipeline",
    path: "/pipeline",
    blurb:
      "Review what will change, publish the pipeline, then enable its route to go live.",
  },
  {
    n: 4,
    title: "Validate",
    path: "/results",
    blurb:
      "See which events were modified, split by detector, team, severity or pipeline.",
  },
];
