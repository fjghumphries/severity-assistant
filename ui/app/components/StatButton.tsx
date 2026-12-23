import React from "react";

/**
 * The clickable shell shared by `KpiCard` and `StatTile`: an unstyled button that is only live
 * (pointer, click) while the figure is above 0, with the screen-reader label to match. `children`
 * receives `active` so the card inside can lift when it can be opened.
 */
export const StatButton = ({
  label,
  value,
  onClick,
  style,
  children,
}: {
  label: string;
  value: number | string;
  onClick?: () => void;
  /** Layout on top of the shared reset (`all: unset`, flex basis, pointer). */
  style?: React.CSSProperties;
  children: (active: boolean) => React.ReactNode;
}) => {
  const active = onClick !== undefined && Number(value) > 0;
  return (
    <button
      type="button"
      onClick={active ? onClick : undefined}
      aria-label={
        active ? `${label}: ${value}. Show details` : `${label}: ${value}`
      }
      style={{
        all: "unset",
        flex: "1 1 180px",
        cursor: active ? "pointer" : "default",
        ...style,
      }}
    >
      {children(active)}
    </button>
  );
};
