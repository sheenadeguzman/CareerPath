export const DONUT_CIRCUMFERENCE = 2 * Math.PI * 40;

/**
 * Computes exact SVG dash lengths and offsets from raw segment counts so donut slices
 * always sum to 100% of the circle circumference without rounding gaps.
 */
export function buildDonutSegments(items) {
  const totalCount = items.reduce((sum, item) => sum + (item.count || 0), 0);
  let cumulativeFraction = 0;

  return items.map((item) => {
    const fraction = totalCount > 0 ? (item.count || 0) / totalCount : 0;
    const offsetFraction = cumulativeFraction;
    cumulativeFraction += fraction;

    return {
      ...item,
      exactLength: fraction * DONUT_CIRCUMFERENCE,
      exactOffset: offsetFraction * DONUT_CIRCUMFERENCE
    };
  });
}
