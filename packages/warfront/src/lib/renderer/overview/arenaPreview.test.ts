import { afterEach, describe, expect, it, vi } from 'vitest';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { ARENA_IDS, ARENAS } from '#lib/game/maps/arenaDefs.js';
import { buildArena } from '#lib/game/maps/arenaFactory.js';
import {
    clearArenaPreviewCache,
    drawArenaPreview,
    paintArenaPreview
} from '#lib/renderer/overview/arenaPreview.js';

function mockCtx(): CanvasRenderingContext2D {
    return {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        lineCap: 'butt',
        fillRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        drawImage: vi.fn()
    } as unknown as CanvasRenderingContext2D;
}

afterEach(() => {
    clearArenaPreviewCache();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('paintArenaPreview', () => {
    it('paints every arena without throwing', () => {
        for (const id of ARENA_IDS) {
            const def = ARENAS[id];
            const arena = buildArena(id, def.maxPlayers, new RandomNumberGenerator('arena-preview-test'));
            const ctx = mockCtx();
            expect(() => paintArenaPreview(ctx, arena, 160, 120)).not.toThrow();
            expect(ctx.fillRect).toHaveBeenCalled();
        }
    });

    it('draws water and bridges for rivergate', () => {
        const arena = buildArena('rivergate', 6, new RandomNumberGenerator('rivergate-preview'));
        const ctx = mockCtx();
        paintArenaPreview(ctx, arena, 160, 120);
        expect(ctx.stroke).toHaveBeenCalled();
        expect(ctx.beginPath).toHaveBeenCalled();
    });
});

describe('drawArenaPreview', () => {
    it('caches and blits a preview onto the target canvas', () => {
        const offscreenCtx = mockCtx();
        const targetCtx = mockCtx();
        const offscreen = {
            width: 0,
            height: 0,
            getContext: vi.fn(() => offscreenCtx)
        } as unknown as HTMLCanvasElement;

        const createElement = vi.fn((tag: string) => {
            if (tag !== 'canvas') throw new Error(`unexpected tag ${tag}`);
            return offscreen;
        });
        vi.stubGlobal('document', { createElement });

        const canvas = {
            width: 160,
            height: 120,
            getContext: vi.fn(() => targetCtx)
        } as unknown as HTMLCanvasElement;

        drawArenaPreview(canvas, 'frostRift');
        expect(createElement).toHaveBeenCalledWith('canvas');
        expect(offscreenCtx.fillRect).toHaveBeenCalled();
        expect(targetCtx.drawImage).toHaveBeenCalledWith(offscreen, 0, 0);

        drawArenaPreview(canvas, 'frostRift');
        expect(createElement).toHaveBeenCalledTimes(1);
        expect(targetCtx.drawImage).toHaveBeenCalledTimes(2);
    });
});
