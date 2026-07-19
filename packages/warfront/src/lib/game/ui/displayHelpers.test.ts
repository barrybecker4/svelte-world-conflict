import { describe, expect, it } from 'vitest';
import { formatRate, formatResourceStock, formatSignedRate } from '$lib/game/ui/economyDisplay';
import { armySizeBySlot, compareLeaderboardPlayers, sortedLeaderboardPlayers } from '$lib/game/ui/leaderboardStats';
import { makeTestPlayer, makeTestState } from '$lib/game/state/testStateFactory';
import { clampWorldPoint, worldFromMinimapPoint } from '$lib/renderer/minimapCoords';

describe('economyDisplay', () => {
    it('formats stock and rates', () => {
        expect(formatResourceStock(500)).toBe('500');
        expect(formatResourceStock(1500)).toBe('1.5k');
        expect(formatSignedRate(12.34)).toBe('+12.3');
        expect(formatSignedRate(-2)).toBe('-2');
        expect(formatRate(12.5)).toBe('12.5');
        expect(formatRate(12)).toBe('12');
    });
});

describe('leaderboardStats', () => {
    it('counts army sizes in one pass', () => {
        const state = makeTestState(2);
        const sizes = armySizeBySlot(state);
        expect(sizes.get(0)).toBeGreaterThanOrEqual(0);
        expect([...sizes.values()].reduce((a, b) => a + b, 0)).toBe(Object.keys(state.units).length);
    });

    it('sorts eliminated players last, then by kills', () => {
        const a = makeTestPlayer(0);
        a.unitsKilled = 5;
        const b = makeTestPlayer(1);
        b.unitsKilled = 10;
        const c = makeTestPlayer(2);
        c.eliminated = true;
        c.unitsKilled = 99;

        expect(compareLeaderboardPlayers(b, a)).toBeLessThan(0);
        expect(compareLeaderboardPlayers(c, a)).toBeGreaterThan(0);

        const state = makeTestState(2);
        state.players[0]!.unitsKilled = 1;
        state.players[1]!.unitsKilled = 5;
        state.players[0]!.eliminated = true;
        const sorted = sortedLeaderboardPlayers(state);
        expect(sorted[0]!.slotIndex).toBe(1);
        expect(sorted[1]!.slotIndex).toBe(0);
    });
});

describe('minimapCoords', () => {
    it('maps canvas points to world with stretch mapping', () => {
        expect(worldFromMinimapPoint(100, 50, 200, 200, 1000, 800)).toEqual({ x: 500, y: 200 });
    });

    it('clamps world points to arena bounds', () => {
        expect(clampWorldPoint(-10, 900, 1000, 800)).toEqual({ x: 0, y: 800 });
    });
});
