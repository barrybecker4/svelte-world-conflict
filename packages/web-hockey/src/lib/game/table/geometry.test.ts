import { describe, expect, it } from 'vitest';
import { buildTable } from '#lib/game/table/buildTable.js';
import { clampToVoronoiZone, malletZoneBoundarySegments } from '#lib/game/table/malletZone.js';
import { viewRotationForSlot } from '#lib/game/table/viewTransform.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
import { reduceWebHockey } from '#lib/game/actions/reduce.js';

describe('table geometry', () => {
    it('builds 2p rectangle with 2 goals', () => {
        const table = buildTable(2);
        expect(table.goals).toHaveLength(2);
        expect(table.vertices).toHaveLength(4);
    });

    it('builds hexagon for 3 and 6', () => {
        const three = buildTable(3);
        const six = buildTable(6);
        expect(three.goals).toHaveLength(3);
        expect(six.goals).toHaveLength(6);
        expect(three.vertices).toHaveLength(6);
        expect(six.vertices).toHaveLength(6);
        expect(
            three.walls.some(w => {
                return Math.hypot(w.bx - w.ax, w.by - w.ay) > WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.8;
            })
        ).toBe(true);
    });

    it('clamps points into voronoi half', () => {
        const table = buildTable(2);
        const g0 = table.goals.find(g => g.slotIndex === 0)!;
        const opp = table.goals.find(g => g.slotIndex === 1)!;
        const far = {
            x: opp.midX * 0.75,
            y: opp.midY * 0.75
        };
        const clamped = clampToVoronoiZone(far.x, far.y, 0, table, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        const d0 = Math.hypot(clamped.x - g0.midX, clamped.y - g0.midY);
        const d1 = Math.hypot(clamped.x - opp.midX, clamped.y - opp.midY);
        expect(d0).toBeLessThanOrEqual(d1 + 1e-3);
        expect(Math.hypot(clamped.x - far.x, clamped.y - far.y)).toBeGreaterThan(1);
    });

    it('keeps 2p mallets inside the left/right sidelines', () => {
        const table = buildTable(2);
        const r = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;
        const home = table.goals.find(g => g.slotIndex === 0)!;
        // Drag well past the left wall while staying in own half.
        const clamped = clampToVoronoiZone(table.centerX - table.width, home.midY - home.outwardY * 80, 0, table, r);
        const minX = Math.min(...table.vertices.map(v => v.x));
        const maxX = Math.max(...table.vertices.map(v => v.x));
        expect(clamped.x).toBeGreaterThanOrEqual(minX + r - 1e-6);
        expect(clamped.x).toBeLessThanOrEqual(maxX - r + 1e-6);

        const right = clampToVoronoiZone(table.centerX + table.width, home.midY - home.outwardY * 80, 0, table, r);
        expect(right.x).toBeLessThanOrEqual(maxX - r + 1e-6);
        expect(right.x).toBeGreaterThanOrEqual(minX + r - 1e-6);
    });

    it('rotates view so goal outward aligns to +Y', () => {
        const table = buildTable(2);
        for (const g of table.goals) {
            const rot = viewRotationForSlot(table, g.slotIndex);
            const c = Math.cos(rot);
            const s = Math.sin(rot);
            const ox = g.outwardX * c - g.outwardY * s;
            const oy = g.outwardX * s + g.outwardY * c;
            expect(oy).toBeGreaterThan(0.9);
            expect(Math.abs(ox)).toBeLessThan(0.2);
        }
    });

    it('draws one midline zone boundary for 2p', () => {
        const table = buildTable(2);
        const segs = malletZoneBoundarySegments(table.goals, table.vertices);
        expect(segs).toHaveLength(1);
        const midY = (segs[0]!.ay + segs[0]!.by) / 2;
        expect(Math.abs(midY - table.centerY)).toBeLessThan(1);
    });

    it('draws four zone boundaries for 4p meeting near center', () => {
        const table = buildTable(4);
        const segs = malletZoneBoundarySegments(table.goals, table.vertices);
        expect(segs.length).toBe(4);
        for (const s of segs) {
            const nearCenter =
                Math.hypot(s.ax - table.centerX, s.ay - table.centerY) < 8 ||
                Math.hypot(s.bx - table.centerX, s.by - table.centerY) < 8;
            expect(nearCenter).toBe(true);
        }
    });

    it('drops sealed goals from zone boundaries', () => {
        const table = buildTable(3);
        table.goals.find(g => g.slotIndex === 1)!.sealed = true;
        const segs = malletZoneBoundarySegments(table.goals, table.vertices);
        expect(segs).toHaveLength(1);
    });
});

describe('reduce', () => {
    it('resign seals goal and eliminates', () => {
        const state = createInitialState(
            'g4',
            [
                { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'B', color: '#0f0', isAI: true },
                { slotIndex: 2, name: 'C', color: '#00f', isAI: true }
            ],
            { tableSize: 3, scoreTo: 7, puckFriction: 'normal' }
        );
        state.phase = 'playing';
        reduceWebHockey(state, { type: 'resign', slotIndex: 1 });
        expect(state.mallets[1]?.active).toBe(false);
        expect(state.table.goals.find(g => g.slotIndex === 1)?.sealed).toBe(true);
        expect(state.eliminated).toContain(1);
        expect(state.phase).toBe('playing');
    });

    it('ends the match when the last human resigns', () => {
        const state = createInitialState(
            'g5',
            [
                { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
                { slotIndex: 1, name: 'B', color: '#0f0', isAI: true },
                { slotIndex: 2, name: 'C', color: '#00f', isAI: true }
            ],
            { tableSize: 3, scoreTo: 7, puckFriction: 'normal' }
        );
        state.phase = 'playing';
        reduceWebHockey(state, { type: 'resign', slotIndex: 0 });
        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('no_humans');
        expect(state.winnerId).toBeUndefined();
    });
});

describe('mallets cannot overlap across zone boundaries (#289)', () => {
    const r = WEB_HOCKEY_CONSTANTS.MALLET_RADIUS;
    const sizes = [2, 3, 4, 5, 6];

    it.each(sizes)('keeps every pair of mallets apart on a %i-player table', size => {
        const table = buildTable(size);
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const R = WEB_HOCKEY_CONSTANTS.TABLE_RADIUS;

        for (const a of table.goals) {
            for (const b of table.goals) {
                if (a.slotIndex >= b.slotIndex) continue;
                // Both reach for the same point on their shared boundary.
                const mx = (a.midX + b.midX) / 2;
                const my = (a.midY + b.midY) / 2;
                const pa = clampToVoronoiZone(mx, my, a.slotIndex, table, r);
                const pb = clampToVoronoiZone(mx, my, b.slotIndex, table, r);
                expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeGreaterThanOrEqual(2 * r - 1e-6);

                for (let i = 0; i < 200; i++) {
                    const qa = clampToVoronoiZone(
                        table.centerX + (rnd() - 0.5) * 2 * R,
                        table.centerY + (rnd() - 0.5) * 2 * R,
                        a.slotIndex,
                        table,
                        r
                    );
                    const qb = clampToVoronoiZone(
                        table.centerX + (rnd() - 0.5) * 2 * R,
                        table.centerY + (rnd() - 0.5) * 2 * R,
                        b.slotIndex,
                        table,
                        r
                    );
                    expect(Math.hypot(qa.x - qb.x, qa.y - qb.y)).toBeGreaterThanOrEqual(2 * r - 1e-6);
                }
            }
        }
    });
});
