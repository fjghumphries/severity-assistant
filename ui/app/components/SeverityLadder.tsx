import React from "react";

import { SEVERITY_COLOR } from "./SeverityBadge";
import { SEVERITY_LEVELS } from "../lib/fleet/severityCounts";

/**
 * The app's motif: the five severity diamonds in a row, darkest (Critical) to palest
 * (Information), the way the Problems app draws them. Purely decorative, so it is hidden from
 * screen readers; it follows the theme because the colours are the same design-token mixes the
 * severity pills use.
 */
export const SeverityLadder = ({ size = 18 }: { size?: number }) => (
  <svg
    aria-hidden="true"
    focusable="false"
    width={size * 5 + 4 * 6}
    height={size}
    viewBox={`0 0 ${size * 5 + 4 * 6} ${size}`}
    style={{ flex: "none" }}
  >
    {SEVERITY_LEVELS.map((level, i) => {
      const cx = i * (size + 6) + size / 2;
      const cy = size / 2;
      const r = size / 2;
      return (
        <polygon
          key={level}
          points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
          fill={SEVERITY_COLOR[level]}
        />
      );
    })}
  </svg>
);
