export type Point = readonly [number, number];
export type Alignment = readonly [Point, Point];
export type CutoutGeometry = { width: number; height: number; eyes: Alignment };

/** Map both lens centres to the marked eyes with uniform scale and rotation. */
export function alignCutout([left, right]: Alignment, [targetLeft, targetRight]: Alignment) {
  const sx = right[0] - left[0];
  const sy = right[1] - left[1];
  const tx = targetRight[0] - targetLeft[0];
  const ty = targetRight[1] - targetLeft[1];
  const normal = sx * sx + sy * sy;
  if (normal < 1 || tx <= 1) return null;
  const a = (sx * tx + sy * ty) / normal;
  const b = (sx * ty - sy * tx) / normal;
  return [a, b, -b, a, targetLeft[0] - a * left[0] + b * left[1],
    targetLeft[1] - b * left[0] - a * left[1]] as const;
}
