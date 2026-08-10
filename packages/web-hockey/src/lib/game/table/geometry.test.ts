import { describe, expect, it } from 'vitest';
import { buildTable, clampToVoronoiZone, viewRotationForSlot } from '$lib/game/table/geometry';
import { WEB_HOCKEY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { applyGoalScoring } from '$lib/game/physics/scoring';
import { createInitialState } from '$lib/game/state/WebHockeyStateFactory';
import { getPlayerColor } from '$lib/game/constants/playerConfigs';
import { reduceWebHockey } from '$lib/game/actions/reduce';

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
        // 3p: every other edge is a solid wall (no goal aperture)
        expect(three.walls.some(w => {
            // solid walls are full edges — longer than a goal stub
            return Math.hypot(w.bx - w.ax, w.by - w.ay) > WEB_HOCKEY_CONSTANTS.TABLE_RADIUS * 0.8;
        })).toBe(true);
    });

    it('clamps points into voronoi half', () => {
        const table = buildTable(2);
        const g0 = table.goals.find(g => g.slotIndex === 0)!;
        const opp = table.goals.find(g => g.slotIndex === 1)!;
        // Deep in opponent half along the centerline axis
        const far = {
            x: opp.midX * 0.75,
            y: opp.midY * 0.75
        };
        const clamped = clampToVoronoiZone(far.x, far.y, 0, table.goals, WEB_HOCKEY_CONSTANTS.MALLET_RADIUS);
        const d0 = Math.hypot(clamped.x - g0.midX, clamped.y - g0.midY);
        const d1 = Math.hypot(clamped.x - opp.midX, clamped.y - opp.midY);
        expect(d0).toBeLessThanOrEqual(d1 + 1e-3);
        // And it should have moved from the far point toward own side
        expect(Math.hypot(clamped.x - far.x, clamped.y - far.y)).toBeGreaterThan(1);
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
});

describe('scoring', () => {
    function players(n: number) {
        return Array.from({ length: n }, (_, i) => ({
            slotIndex: i,
            name: `P${i}`,
            color: getPlayerColor(i),
            isAI: i > 0
        }));
    }

    it('2p own goal credits opponent', () => {
        const state = createInitialState('g1', players(2), { tableSize: 2, scoreTo: 7 });
        state.lastTouchSlot = 0;
        applyGoalScoring(state, 0, 0);
        expect(state.scores[1]).toBe(1);
        expect(state.scores[0]).toBe(0);
    });

    it('3p own goal gives others a point', () => {
        const state = createInitialState('g2', players(3), { tableSize: 3, scoreTo: 7 });
        applyGoalScoring(state, 0, 0);
        expect(state.scores[0]).toBe(0);
        expect(state.scores[1]).toBe(1);
        expect(state.scores[2]).toBe(1);
    });

    it('3p score on opponent', () => {
        const state = createInitialState('g3', players(3), { tableSize: 3, scoreTo: 7 });
        applyGoalScoring(state, 1, 0);
        expect(state.scores[0]).toBe(1);
        expect(state.scores[1]).toBe(-1);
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
            { tableSize: 3, scoreTo: 7 }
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
            { tableSize: 3, scoreTo: 7 }
        );
        state.phase = 'playing';
        reduceWebHockey(state, { type: 'resign', slotIndex: 0 });
        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('no_humans');
        expect(state.winnerId).toBeUndefined();
    });
});
