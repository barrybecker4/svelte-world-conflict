import { describe, expect, it } from 'vitest';
import { buildTable } from '#lib/game/table/buildTable.js';
import { viewFitBox, viewFitSize, viewRotationForSlot } from '#lib/game/table/viewTransform.js';
import { canvasToWorld } from '#lib/game/rendering/arenaFrame.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { TableGeometry, WebHockeyState } from '#lib/game/entities/gameTypes.js';

const PAD = 24;

/** Mirror of drawArenaFrame's transform: world point → canvas pixel. */
function worldToCanvas(table: TableGeometry, viewSlot: number, w: number, h: number, x: number, y: number) {
    const fit = viewFitSize(table, viewSlot);
    const scale = Math.min((w - PAD * 2) / fit.width, (h - PAD * 2) / fit.height);
    const box = viewFitBox(table, viewSlot);
    const rot = viewRotationForSlot(table, viewSlot);
    const dx = x - table.centerX;
    const dy = y - table.centerY;
    const rx = dx * Math.cos(rot) - dy * Math.sin(rot);
    const ry = dx * Math.sin(rot) + dy * Math.cos(rot);
    return { px: w / 2 + (rx - box.offsetX) * scale, py: h / 2 + (ry - box.offsetY) * scale };
}

const sizes = Array.from(
    { length: WEB_HOCKEY_CONSTANTS.MAX_PLAYERS - WEB_HOCKEY_CONSTANTS.MIN_PLAYERS + 1 },
    (_, i) => WEB_HOCKEY_CONSTANTS.MIN_PLAYERS + i
);

describe('view fit (#288)', () => {
    it.each(sizes)('keeps every corner of a %i-player table inside the canvas for every seat', size => {
        const table = buildTable(size);
        for (const goal of table.goals) {
            for (const [w, h] of [
                [1920, 900],
                [800, 1000]
            ]) {
                for (const v of table.vertices) {
                    const { px, py } = worldToCanvas(table, goal.slotIndex, w!, h!, v.x, v.y);
                    expect(px).toBeGreaterThanOrEqual(PAD - 0.5);
                    expect(px).toBeLessThanOrEqual(w! - PAD + 0.5);
                    expect(py).toBeGreaterThanOrEqual(PAD - 0.5);
                    expect(py).toBeLessThanOrEqual(h! - PAD + 0.5);
                }
            }
        }
    });

    it('round-trips pointer mapping on an off-center (pentagon) table', () => {
        const table = buildTable(5);
        const w = 1200;
        const h = 900;
        const canvas = {
            width: w,
            height: h,
            getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h })
        } as unknown as HTMLCanvasElement;
        const state = { table } as WebHockeyState;
        const target = table.goals[0]!;

        const { px, py } = worldToCanvas(table, 0, w, h, target.midX, target.midY);
        const world = canvasToWorld(canvas, px, py, state, 0);

        expect(world.x).toBeCloseTo(target.midX, 6);
        expect(world.y).toBeCloseTo(target.midY, 6);
    });
});
