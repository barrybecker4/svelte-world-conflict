import { describe, expect, it } from 'vitest';
import { ghostSpriteVisible, shouldDropGhostOnStructureGone } from '#lib/renderer/core/fogGhosts.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

function visionWithVisible(cols: number, rows: number, visibleCells: number[]): VisionGrid {
    const visible = new Uint8Array(cols * rows);
    for (const idx of visibleCells) visible[idx] = 1;
    return { cols, rows, visible };
}

describe('shouldDropGhostOnStructureGone', () => {
    it('drops immediately when fog is off', () => {
        expect(shouldDropGhostOnStructureGone(false, null, 10, 10)).toBe(true);
    });

    it('keeps ghost when cell is not visible', () => {
        const vision = visionWithVisible(4, 4, []);
        expect(shouldDropGhostOnStructureGone(true, vision, 8, 8)).toBe(false);
    });

    it('drops ghost when the cell is currently visible', () => {
        // CELL_SIZE is 16; point (8,8) maps to cell (0,0)
        const vision = visionWithVisible(4, 4, [0]);
        expect(shouldDropGhostOnStructureGone(true, vision, 8, 8)).toBe(true);
    });
});

describe('ghostSpriteVisible', () => {
    it('hides ghosts when fog is off', () => {
        expect(ghostSpriteVisible(false, false)).toBe(false);
    });

    it('shows ghost only when live entity is hidden', () => {
        expect(ghostSpriteVisible(true, true)).toBe(false);
        expect(ghostSpriteVisible(true, false)).toBe(true);
    });
});
