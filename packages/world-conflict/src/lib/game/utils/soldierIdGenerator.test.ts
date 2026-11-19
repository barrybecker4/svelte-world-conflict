import { describe, it, expect } from 'vitest';
import { nextSoldierIdForState } from './soldierIdGenerator';
import { GameStateAccessors } from '#lib/game/state/GameStateAccessors.js';
import type { GameStateData } from '#lib/game/entities/gameTypes.js';

function stateWith(soldiersByRegion: Record<number, { i: number }[]>): GameStateData {
    return { soldiersByRegion } as unknown as GameStateData;
}

describe('nextSoldierIdForState', () => {
    it('returns 1 for a state with no soldiers', () => {
        expect(nextSoldierIdForState(stateWith({}))).toBe(1);
    });

    it('returns max existing id + 1', () => {
        expect(nextSoldierIdForState(stateWith({ 0: [{ i: 3 }, { i: 41 }], 5: [{ i: 7 }] }))).toBe(42);
    });
});

describe('GameStateAccessors.addSoldiersToRegion', () => {
    it('never reuses an existing soldier id', () => {
        const state = stateWith({ 0: [{ i: 1 }, { i: 2 }], 1: [{ i: 10 }] });
        new GameStateAccessors(state).addSoldiersToRegion(1, 3);
        const ids = Object.values(state.soldiersByRegion).flatMap(list => list.map(s => s.i));
        expect(new Set(ids).size).toBe(ids.length);
        expect(state.soldiersByRegion[1].map(s => s.i)).toEqual([10, 11, 12, 13]);
    });

    it('is deterministic: replaying on equal states yields identical ids', () => {
        const a = stateWith({ 0: [{ i: 5 }], 2: [{ i: 9 }] });
        const b = JSON.parse(JSON.stringify(a)) as GameStateData;
        new GameStateAccessors(a).addSoldiersToRegion(2, 2);
        new GameStateAccessors(b).addSoldiersToRegion(2, 2);
        expect(a.soldiersByRegion).toEqual(b.soldiersByRegion);
    });
});
