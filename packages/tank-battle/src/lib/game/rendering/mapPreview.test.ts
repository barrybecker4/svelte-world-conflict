import { describe, expect, it, vi } from 'vitest';
import { drawMapPreview } from './mapPreview';
import type { MapDefinition } from '#lib/game/maps/types.js';

describe('drawMapPreview', () => {
    it('draws wall cells from grid', () => {
        const map: MapDefinition = {
            id: 'test',
            name: 'Test',
            description: 'Test map',
            grid: [
                [1, 0],
                [0, 1]
            ],
            spawns: [{ x: 0, y: 0, angle: 0 }]
        };

        const fillRect = vi.fn();
        const strokeRect = vi.fn();
        const ctx = {
            fillStyle: '',
            fillRect,
            strokeStyle: '',
            lineWidth: 0,
            strokeRect
        } as unknown as CanvasRenderingContext2D;

        drawMapPreview(ctx, map, 100);

        expect(fillRect).toHaveBeenCalled();
        expect(strokeRect).toHaveBeenCalled();
    });
});
