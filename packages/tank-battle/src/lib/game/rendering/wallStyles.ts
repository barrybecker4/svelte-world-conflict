const WALL_FILL_RGB = { r: 100, g: 116, b: 139 } as const;
const WALL_STROKE_RGB = { r: 148, g: 163, b: 184 } as const;
const DAMAGED_BRIGHTNESS = 0.65;

function rgba(
    rgb: { r: number; g: number; b: number },
    alpha: number,
    brightness = 1
): string {
    const scale = brightness;
    return `rgba(${Math.round(rgb.r * scale)}, ${Math.round(rgb.g * scale)}, ${Math.round(rgb.b * scale)}, ${alpha})`;
}

export function wallFillStyle(healthPct: number): string {
    const alpha = 0.4 + healthPct * 0.6;
    const brightness = healthPct < 1 ? DAMAGED_BRIGHTNESS : 1;
    return rgba(WALL_FILL_RGB, alpha, brightness);
}

export function wallStrokeStyle(healthPct: number): string {
    const alpha = 0.4 + healthPct * 0.6;
    const brightness = healthPct < 1 ? DAMAGED_BRIGHTNESS : 1;
    return rgba(WALL_STROKE_RGB, alpha, brightness);
}

/** Full-opacity gray used in map preview thumbnails. */
export const MAP_PREVIEW_WALL_FILL = 'rgba(100, 116, 139, 0.9)';
