import React from "react";

import { Notice } from "./Notice";

/** Shown whenever Observe is the selected mode. Observe leaves event.severity alone, so on a profile
 * that is already live it would silently switch its working rules off. */
export const ObserveWarning = () => (
  <Notice tone="warning" title="Meant for the first go-live of a profile">
    While Observe is on, this profile does not change event.severity, so any
    rules already live stop applying. Switch back to Live once you have compared
    the results.
  </Notice>
);
