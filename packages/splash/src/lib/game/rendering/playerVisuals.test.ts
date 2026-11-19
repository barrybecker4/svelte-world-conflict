import { describe, expect, it } from 'vitest';
import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { parseCssColor } from '#lib/game/rendering/splatKernels.js';
import { soupPaletteFromPlayers, spigotColorFromPlayer, structureTintFromPlayer } from './playerVisuals';

function relativeLuminance(hex: string): number {
    const { r, g, b } = parseCssColor(hex);
    const lin = (c: number) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function chroma(hex: string): number {
    const { r, g, b } = parseCssColor(hex);
    return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
}

describe('soupPaletteFromPlayers', () => {
    it('uses compact player order, not slotIndex into PLAYER_COLORS', () => {
        const palette = soupPaletteFromPlayers([
            { color: SPLASH_CONSTANTS.PLAYER_COLORS[0]! },
            { color: SPLASH_CONSTANTS.PLAYER_COLORS[2]! }
        ]);
        expect(palette).toEqual(['#51B8FF', '#7CFF6B']);
        expect(palette[1]).not.toBe(SPLASH_CONSTANTS.PLAYER_COLORS[1]);
    });
});

describe('spigotColorFromPlayer', () => {
    it('keeps hue while darkening and desaturating the player color', () => {
        const player = SPLASH_CONSTANTS.PLAYER_COLORS[2]!;
        const spigot = spigotColorFromPlayer(player);
        expect(spigot).toMatch(/^#[0-9a-f]{6}$/);
        expect(relativeLuminance(spigot)).toBeLessThan(relativeLuminance(player));
        expect(chroma(spigot)).toBeLessThan(chroma(player));

        const p = parseCssColor(player);
        const s = parseCssColor(spigot);
        expect(s.g).toBeGreaterThan(s.r);
        expect(s.g).toBeGreaterThan(s.b);
        expect(p.g).toBeGreaterThan(p.r);
    });
});

describe('structureTintFromPlayer', () => {
    it('stays near-white while shifting toward the player hue', () => {
        const player = SPLASH_CONSTANTS.PLAYER_COLORS[0]!;
        const tint = structureTintFromPlayer(player);
        expect(tint).toMatch(/^#[0-9a-f]{6}$/);
        expect(relativeLuminance(tint)).toBeGreaterThan(relativeLuminance(player));
        expect(chroma(tint)).toBeLessThan(chroma(player));

        const t = parseCssColor(tint);
        const p = parseCssColor(player);
        expect(t.b).toBeGreaterThan(t.r);
        expect(p.b).toBeGreaterThan(p.r);
        expect(t.r).toBeGreaterThan(200);
        expect(t.g).toBeGreaterThan(200);
        expect(t.b).toBeGreaterThan(200);
    });
});
