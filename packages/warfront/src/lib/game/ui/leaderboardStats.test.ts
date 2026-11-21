import { describe, expect, it } from 'vitest';
import { armySizeBySlot, compareLeaderboardPlayers, sortedLeaderboardPlayers } from '#lib/game/ui/leaderboardStats.js';
import { makeTestPlayer, makeTestState } from '#lib/game/state/testStateFactory.js';

describe('leaderboardStats', () => {
    it('counts army sizes in one pass', () => {
        const state = makeTestState(2);
        const sizes = armySizeBySlot(state);
        expect(sizes.get(0)).toBeGreaterThanOrEqual(0);
        expect([...sizes.values()].reduce((a, b) => a + b, 0)).toBe(Object.keys(state.units).length);
    });

    it('keeps a stable slot order regardless of kills or elimination', () => {
        const a = makeTestPlayer(0);
        a.unitsKilled = 5;
        const b = makeTestPlayer(1);
        b.unitsKilled = 10;
        const c = makeTestPlayer(2);
        c.eliminated = true;

        expect(compareLeaderboardPlayers(a, b)).toBeLessThan(0);
        expect(compareLeaderboardPlayers(c, a)).toBeGreaterThan(0);

        const state = makeTestState(2);
        state.players[0]!.unitsKilled = 1;
        state.players[1]!.unitsKilled = 5;
        state.players[0]!.eliminated = true;
        const sorted = sortedLeaderboardPlayers(state);
        expect(sorted.map(p => p.slotIndex)).toEqual([0, 1]);
    });

    it('groups by team in teams mode, then by slot', () => {
        const a = makeTestPlayer(0);
        a.teamId = 1;
        const b = makeTestPlayer(1);
        b.teamId = 0;
        expect(compareLeaderboardPlayers(a, b, true)).toBeGreaterThan(0);
        expect(compareLeaderboardPlayers(a, b, false)).toBeLessThan(0);
    });
});
