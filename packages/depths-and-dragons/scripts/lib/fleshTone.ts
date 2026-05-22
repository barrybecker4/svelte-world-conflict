/**
 * Heuristic skin-tone classifier on linear sRGB bytes (0-255 each channel).
 * Picks up a range from very light to medium-dark warm tones while rejecting
 * neutrals (low saturation) and cool colors (red <= green/blue).
 */
export function isFleshTone(r: number, g: number, b: number): boolean {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max - min < 15) return false;
    if (r < 55 || g < 35 || b < 25) return false;
    if (r <= g || r <= b) return false;
    if (r - g > 95 || r - b > 115) return false;
    return true;
}

export interface FleshCentroid {
    /** Mean X coordinate of skin-tone pixels (in band-local pixel coords). */
    x: number;
    /** Mean Y coordinate of skin-tone pixels (in band-local pixel coords). */
    y: number;
    /** Total number of skin-tone pixels sampled. */
    count: number;
}

/**
 * Scan the top `zoneHeight` rows of an interleaved-channel RGB(A) raw buffer
 * for skin-tone pixels and return their centroid.
 */
export function fleshCentroid(
    data: Uint8Array | Buffer,
    width: number,
    zoneHeight: number,
    channels: number
): FleshCentroid {
    let x = 0;
    let y = 0;
    let count = 0;
    for (let py = 0; py < zoneHeight; py++) {
        for (let px = 0; px < width; px++) {
            const i = (py * width + px) * channels;
            if (isFleshTone(data[i]!, data[i + 1]!, data[i + 2]!)) {
                x += px;
                y += py;
                count++;
            }
        }
    }
    return { x, y, count };
}
