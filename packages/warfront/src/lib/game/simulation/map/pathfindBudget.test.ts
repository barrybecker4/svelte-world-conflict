import { describe, expect, it } from 'vitest';
import {
    beginTickPathfindBudget,
    cheapSteerPath,
    consumePathfindSlot,
    endTickPathfindBudget,
    getPathfindStats,
    notePathfindCall
} from '$lib/game/simulation/map/pathfindBudget';

describe('pathfindBudget', () => {
    it('allows unlimited searches outside a tick', () => {
        endTickPathfindBudget();
        for (let i = 0; i < 100; i++) expect(consumePathfindSlot()).toBe(true);
    });

    it('caps full searches during a tick', () => {
        beginTickPathfindBudget(3);
        expect(consumePathfindSlot()).toBe(true);
        expect(consumePathfindSlot()).toBe(true);
        expect(consumePathfindSlot()).toBe(true);
        expect(consumePathfindSlot()).toBe(false);
        notePathfindCall(1.5, false);
        expect(getPathfindStats().budgetHits).toBe(1);
        expect(cheapSteerPath(10, 20)).toEqual([{ x: 10, y: 20 }]);
        endTickPathfindBudget();
        expect(consumePathfindSlot()).toBe(true);
    });
});
