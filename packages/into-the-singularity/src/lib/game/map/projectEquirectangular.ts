/**
 * Equirectangular projection for optional SVG / tests (WGS84 lon/lat to pixel coords).
 */
export function lonLatToXY(
    lon: number,
    lat: number,
    width: number,
    height: number
): { x: number; y: number } {
    const x = ((lon + 180) / 360) * width;
    const y = ((90 - lat) / 180) * height;
    return { x, y };
}
