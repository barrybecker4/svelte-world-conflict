import { describe, expect, it } from 'vitest';
import { fermiResyncDelayMs } from './fermiResync';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord } from '#lib/game/types.js';

const NOW = 1_000_000;

function revealGame(acknowledged: number[], phaseEndsAt: number): GameRecord {
    const game = createNewGameRecord('fermi-resync', 'A', 3, PLAYER_COLORS, 'easy', 1);
    game.players[1]!.name = 'B';
    game.players[2]!.name = 'C';
    activateGameFromLobby(game, NOW);
    game.fermi.phase = 'REVEAL';
    game.fermi.phaseEndsAt = phaseEndsAt;
    game.fermi.revealDwellAck = Object.fromEntries(acknowledged.map(slot => [String(slot), true]));
    return game;
}

describe('fermiResyncDelayMs', () => {
    const playing = { uiPhase: 'playing' as const, failedLoads: 0, now: NOW };

    it('asks again just after the countdown expires', () => {
        const delay = fermiResyncDelayMs({ ...playing, game: revealGame([0, 1], NOW + 20_000) });
        expect(delay).toBeGreaterThan(20_000);
        expect(delay).toBeLessThan(21_000);
    });

    it('keeps asking while an expired countdown has not advanced', () => {
        const delay = fermiResyncDelayMs({ ...playing, game: revealGame([0, 1], NOW - 5000) });
        expect(delay).toBeGreaterThan(0);
        expect(delay).toBeLessThanOrEqual(2000);
    });

    it('stays quiet while waiting on several players with no countdown', () => {
        expect(fermiResyncDelayMs({ ...playing, game: revealGame([0], NOW + 20_000) })).toBeNull();
    });

    it('retries a failed load with a capped backoff, even with no countdown', () => {
        const game = revealGame([0], NOW + 20_000);
        const delays = [1, 2, 3, 10].map(failedLoads => fermiResyncDelayMs({ ...playing, game, failedLoads }));
        expect(delays).toEqual([1000, 2000, 4000, 10_000]);
    });

    it('retries a failed load on the Game over screen so a rematch link is not lost', () => {
        const game = { ...revealGame([0, 1, 2], NOW), status: 'COMPLETED' as const };
        expect(fermiResyncDelayMs({ ...playing, uiPhase: 'completed', game, failedLoads: 1 })).toBe(1000);
        expect(fermiResyncDelayMs({ ...playing, uiPhase: 'completed', game })).toBeNull();
    });

    it('does nothing outside a game in play', () => {
        expect(fermiResyncDelayMs({ ...playing, uiPhase: 'waiting', game: null, failedLoads: 3 })).toBeNull();
    });
});
