import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Select } from "@dynatrace/strato-components/forms";

import type { Dimension, Filters } from "../../lib/monitor/derive";

export interface FilterOption {
  dim: Dimension;
  label: string;
  options: { value: string; count: number }[];
}

/** One multi-select per filter dimension, with a Clear button once any is set. */
export const ResultsFilters = ({
  options,
  filters,
  onChange,
  onClear,
  active,
}: {
  options: FilterOption[];
  filters: Filters;
  onChange: (dim: Dimension, values: string[]) => void;
  onClear: () => void;
  active: boolean;
}) => (
  <Flex gap={12} flexWrap="wrap" alignItems="flex-end">
    {options.map((f) => (
      <Flex
        key={f.dim}
        flexDirection="column"
        gap={4}
        style={{ minWidth: 180 }}
      >
        <Text>{f.label}</Text>
        <Select
          multiple
          clearable
          value={filters[f.dim] ?? []}
          onChange={(v: string[]) => onChange(f.dim, v)}
        >
          <Select.Content>
            {f.options.map((o) => (
              <Select.Option key={o.value} value={o.value}>
                {o.value} ({o.count})
              </Select.Option>
            ))}
          </Select.Content>
        </Select>
      </Flex>
    ))}
    {active && (
      <Button variant="emphasized" onClick={onClear}>
        Clear filters
      </Button>
    )}
  </Flex>
);
