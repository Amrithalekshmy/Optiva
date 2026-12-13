import { dimensions, type ComfortableFrame, type RecordedMeasurements } from "./intelligence";

export function compareFrames(reference: ComfortableFrame, listing: RecordedMeasurements) {
  return dimensions.flatMap(([key, label]) => {
    const mine = reference[key];
    const offered = listing[key];
    if (mine == null || !offered) return [];
    const difference = Math.round((offered.value - mine) * 10) / 10;
    const direction = key === "temple_length" ? ["shorter", "longer"] :
      key === "lens_height" ? ["shorter", "taller"] : ["narrower", "wider"];
    const uncertainty = offered.uncertainty_mm;
    const description = uncertainty != null && Math.abs(difference) <= uncertainty
      ? "Close within the photo estimate"
      : difference === 0 ? "Same recorded size"
      : Math.abs(difference) + " mm " + direction[difference > 0 ? 1 : 0];
    return [{ key, label, mine, offered, description }];
  });
}
