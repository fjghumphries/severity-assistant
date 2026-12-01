import React from "react";

import { ToggleButtonGroup } from "@dynatrace/strato-components/forms";

export interface QuickTab<T extends string> {
  value: T;
  label: string;
  count: number;
}

/** The status tabs above a table, each with its count: one click to the slice an admin wants. */
export function QuickTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (value: T) => void;
  tabs: QuickTab<T>[];
}) {
  return (
    <ToggleButtonGroup value={value} onChange={(v) => onChange(v as T)}>
      {tabs.map((t) => (
        <ToggleButtonGroup.Item key={t.value} value={t.value}>
          {`${t.label} (${t.count})`}
        </ToggleButtonGroup.Item>
      ))}
    </ToggleButtonGroup>
  );
}
