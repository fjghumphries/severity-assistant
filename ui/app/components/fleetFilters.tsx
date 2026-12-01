import React from "react";

import {
  FilterBar,
  type FilterItemValues,
} from "@dynatrace/strato-components/filters";
import { Select, TextInput } from "@dynatrace/strato-components/forms";

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * One multi-select item for a Strato `FilterBar`. A function, not a component: the FilterBar reads
 * the control straight from the item's child, so a wrapper component would hide its props.
 */
export function selectFilterItem(
  name: string,
  label: string,
  options: FilterOption[],
  searchable = false,
): React.ReactElement {
  return (
    <FilterBar.Item key={name} name={name} label={label}>
      <Select<string, true> multiple>
        <Select.Trigger placeholder="Any" />
        {searchable && <Select.Filter />}
        <Select.Content width="auto">
          {options.map((o) => (
            <Select.Option key={o.value} value={o.value}>
              {o.label}
            </Select.Option>
          ))}
        </Select.Content>
      </Select>
    </FilterBar.Item>
  );
}

/** The free-text search item. */
export function searchFilterItem(
  name: string,
  label: string,
  placeholder: string,
): React.ReactElement {
  return (
    <FilterBar.Item key={name} name={name} label={label}>
      <TextInput placeholder={placeholder} />
    </FilterBar.Item>
  );
}

/** Reads a multi-select item's value out of the FilterBar's change payload. */
export function readStrings(values: FilterItemValues, name: string): string[] {
  const v = values[name]?.value;
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === "string")
    : [];
}

export function readText(values: FilterItemValues, name: string): string {
  const v = values[name]?.value;
  return typeof v === "string" ? v : "";
}
