import React from "react";

import { Text } from "@dynatrace/strato-components/typography";
import Colors from "@dynatrace/strato-design-tokens/colors";

export interface NavListItem<T extends string> {
  id: T;
  label: string;
  /** A short count or marker on the right (e.g. a number of questions). */
  trailing?: React.ReactNode;
}

/** One selectable row: a left-edge marker and a tinted background when selected, children spread
 * to the two ends (label left, `trailing` right). Shared with the profile list. */
export const NavRow = ({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-current={selected ? "true" : undefined}
    style={{
      all: "unset",
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      width: "100%",
      cursor: "pointer",
      padding: "10px 12px",
      borderRadius: 6,
      borderLeft: `3px solid ${selected ? Colors.Border.Primary.Default : "transparent"}`,
      background: selected
        ? Colors.Background.Container.Primary.Emphasized
        : undefined,
    }}
  >
    {children}
  </button>
);

/**
 * A vertical list of sections, one selected: the left pane of a two-pane page, as in the Settings
 * app. Strato has no list-navigation component, so this is built from Strato text and design tokens
 * (the profile list uses the same row).
 */
export function NavList<T extends string>({
  items,
  selected,
  onSelect,
  label,
}: {
  items: NavListItem<T>[];
  selected: T;
  onSelect: (id: T) => void;
  label: string;
}) {
  return (
    <nav
      aria-label={label}
      style={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      {items.map((it) => {
        const on = it.id === selected;
        return (
          <NavRow key={it.id} selected={on} onClick={() => onSelect(it.id)}>
            <Text textStyle={on ? "base-emphasized" : "base"}>{it.label}</Text>
            {it.trailing}
          </NavRow>
        );
      })}
    </nav>
  );
}
