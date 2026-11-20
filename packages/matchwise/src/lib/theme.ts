import type { AttrValue } from './game/types.js';

/** Neon Arcade hue palette (index 0 orange, 1 pink, 2 blue). */
export const NEON_HUE_COLORS = ['#FFAA33', '#F25CA8', '#45B7FF'] as const;

export const NEON_GLOW_COLORS = [
    'rgba(255, 170, 51, 0.55)',
    'rgba(242, 92, 168, 0.55)',
    'rgba(69, 183, 255, 0.55)'
] as const;

/** Pip pixel size for count 1 / 2 / 3 (AttrValue 0 / 1 / 2). */
export const PIP_SIZES_NORMAL = [88, 72, 54] as const;

/** Compact pip sizes for mini / history tiles. */
export const PIP_SIZES_MINI = [28, 22, 16] as const;

export const HATCH_NEUTRAL = '#DCE3F7';

export function hueColor(hue: AttrValue): string {
    return NEON_HUE_COLORS[hue] ?? NEON_HUE_COLORS[0];
}

export function hueGlow(hue: AttrValue): string {
    return NEON_GLOW_COLORS[hue] ?? NEON_GLOW_COLORS[0];
}

export function pipSizePx(count: AttrValue, size: 'normal' | 'mini' = 'normal'): number {
    const table = size === 'mini' ? PIP_SIZES_MINI : PIP_SIZES_NORMAL;
    return table[count] ?? table[0];
}
