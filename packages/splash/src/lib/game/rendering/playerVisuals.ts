import { parseCssColor, type Rgb } from '#lib/game/rendering/splatKernels.js';

/** Compact emit-index palette: soup color i matches `players[i]`, not slotIndex. */
export function soupPaletteFromPlayers(players: readonly { color: string }[]): string[] {
    return players.map(p => p.color);
}

/**
 * Spigot fill: same hue as the player, a bit darker and less saturated so the
 * stream reads as the brighter liquid.
 */
export function spigotColorFromPlayer(playerColor: string): string {
    const rgb = parseCssColor(playerColor);
    const gray = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
    const desat = 0.38;
    const darken = 0.68;
    return rgbToHex({
        r: channel((rgb.r * (1 - desat) + gray * desat) * darken),
        g: channel((rgb.g * (1 - desat) + gray * desat) * darken),
        b: channel((rgb.b * (1 - desat) + gray * desat) * darken)
    });
}

const STRUCTURE_BASE = { r: 248, g: 250, b: 252 }; // #f8fafc
/** How much player hue bleeds into the dam fill (rest stays near-white). */
const STRUCTURE_TINT = 0.22;

/** Pale dam fill: mostly white, lightly tinted toward the builder's color. */
export function structureTintFromPlayer(playerColor: string): string {
    const rgb = parseCssColor(playerColor);
    const t = STRUCTURE_TINT;
    return rgbToHex({
        r: channel(STRUCTURE_BASE.r * (1 - t) + rgb.r * t),
        g: channel(STRUCTURE_BASE.g * (1 - t) + rgb.g * t),
        b: channel(STRUCTURE_BASE.b * (1 - t) + rgb.b * t)
    });
}

function channel(n: number): number {
    return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(rgb: Rgb): string {
    const hex = (n: number) => n.toString(16).padStart(2, '0');
    return `#${hex(rgb.r)}${hex(rgb.g)}${hex(rgb.b)}`;
}
