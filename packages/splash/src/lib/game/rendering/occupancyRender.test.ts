import { describe, expect, it, vi } from 'vitest';
import { createEmptyOccupancy, cellIndex } from '#lib/mpm/occupancy/index.js';
import { drawOwnedOccupancy } from './occupancyRender';
import { structureTintFromPlayer } from './playerVisuals';

describe('drawOwnedOccupancy', () => {
    it('fills with tint and borders exposed edges in player color', () => {
        const n = 4;
        const occ = createEmptyOccupancy(n);
        occ[cellIndex(1, 1, n)] = 1;
        const players = [{ color: '#51B8FF' }];
        const styles: string[] = [];
        const fillRect = vi.fn();
        const ctx = {
            set fillStyle(v: string) {
                styles.push(v);
            },
            get fillStyle() {
                return styles[styles.length - 1] ?? '';
            },
            fillRect
        } as unknown as CanvasRenderingContext2D;

        drawOwnedOccupancy(ctx, occ, players, n, 10, 10);

        expect(styles[0]).toBe(structureTintFromPlayer('#51B8FF'));
        expect(fillRect.mock.calls[0]).toEqual([10, 20, 10.5, 10.5]);
        // Border pass sets player color once, then draws all exposed edges.
        expect(styles[1]).toBe('#51B8FF');
        expect(fillRect).toHaveBeenCalledTimes(5);
    });

    it('draws a border between differently owned neighbors', () => {
        const n = 4;
        const occ = createEmptyOccupancy(n);
        occ[cellIndex(1, 1, n)] = 1;
        occ[cellIndex(2, 1, n)] = 2;
        const players = [{ color: '#51B8FF' }, { color: '#FF6B6B' }];
        const fillRect = vi.fn();
        const ctx = {
            fillStyle: '',
            fillRect
        } as unknown as CanvasRenderingContext2D;

        drawOwnedOccupancy(ctx, occ, players, n, 10, 10);

        // Two tint fills + borders (each cell has 4 edges; shared vertical edge is "foreign" for both).
        expect(fillRect.mock.calls.length).toBe(2 + 8);
    });
});
