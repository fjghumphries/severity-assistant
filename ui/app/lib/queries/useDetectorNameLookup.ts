import { useMemo } from "react";
import { detectorDisplayName, indexDetectors } from "../rules/staleDetectors";
import type { AnomalyDetectorOption } from "./useAnomalyDetectors";

/** Builds a lookup from a detector's stable objectId to its human-readable name (D18). */
export function useDetectorNameLookup(
  detectors: AnomalyDetectorOption[],
  /** False while the detectors load or when reading them failed: then a missing one is "unknown". */
  readable = true,
) {
  return useMemo(() => {
    const index = indexDetectors(detectors);
    return (objectId: string) => detectorDisplayName(objectId, index, readable);
  }, [detectors, readable]);
}
