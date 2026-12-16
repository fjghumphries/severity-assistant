import React from "react";

import { Notice } from "../../components/Notice";
import type { Rule } from "../../lib/types/rule";

/**
 * Rules on an anomaly detector that is switched off: the detector raises no events, so they have
 * nothing to act on. Shown on Rules and before publishing; names each rule and its detector.
 */
export const DisabledDetectorNotice = ({
  rules,
  detectorName,
}: {
  /** Enabled rules whose detector exists but is switched off (`disabledDetectorRules`). */
  rules: Rule[];
  detectorName: (id: string) => string;
}) => {
  if (rules.length === 0) return null;
  const many = rules.length !== 1;
  return (
    <Notice
      tone="warning"
      title={`${rules.length} rule${many ? "s" : ""} target${many ? "" : "s"} a detector that is switched off`}
    >
      A detector that is off raises no events, so{" "}
      {many ? "these rules have" : "this rule has"} nothing to act on. Switch
      the detector on in Anomaly detection, or point{" "}
      {many ? "the rules" : "the rule"} at one that is on. Affected:{" "}
      {rules
        .slice(0, 5)
        .map((r) => `${r.name} (${detectorName(r.detector_id ?? "")})`)
        .join(", ")}
      {rules.length > 5 ? `, and ${rules.length - 5} more` : ""}.
    </Notice>
  );
};
