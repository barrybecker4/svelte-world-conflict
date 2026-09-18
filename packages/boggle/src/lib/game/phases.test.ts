import { describe, expect, it, beforeEach } from 'vitest';
import { createNewGameRecord } from './initialState';
import { activateGameFromLobby } from './startFromLobby';
import { advanceBogglePhases, beginPlayingPhase } from './phases';
import { PLAYER_COLORS, RESULTS_DWELL_MS } from './constants';
import { setDictionaryForTests } from './dictionary';

describe('phases', () => {
    beforeEach(() => {
        setDictionaryForTests(['CAT']);
    });

    it('starts playing with board and timer', () => {
        const game = createNewGameRecord('boggle-test', 'Host', 2, PLAYER_COLORS, 60_000);
        activateGameFromLobby(game, 1_000);
        expect(game.status).toBe('ACTIVE');
        expect(game.boggle.boardSize).toBe(4);
        expect(game.boggle.grid).toHaveLength(4);
        expect(game.boggle.phaseEndsAt).toBe(61_000);
        expect(game.boggle.allPuzzleWords).toBeNull();
    });

    it('honors configured board size', () => {
        const game = createNewGameRecord('boggle-test', 'Host', 1, PLAYER_COLORS, 60_000, 5);
        beginPlayingPhase(game, 1_000);
        expect(game.boggle.grid).toHaveLength(5);
        expect(game.boggle.grid[0]).toHaveLength(5);
    });

    it('advances to results then completed', () => {
        const game = createNewGameRecord('boggle-test', 'Host', 1, PLAYER_COLORS, 60_000);
        beginPlayingPhase(game, 1_000);
        game.status = 'ACTIVE';
        game.boggle.wordsBySlot['0'] = ['CAT'];

        expect(advanceBogglePhases(game, 61_000)).toBe(true);
        expect(game.boggle.phase).toBe('RESULTS');
        expect(game.status).toBe('COMPLETED');
        expect(game.boggle.breakdown).not.toBeNull();
        expect(game.boggle.allPuzzleWords).not.toBeNull();
        expect(Array.isArray(game.boggle.allPuzzleWords)).toBe(true);

        expect(advanceBogglePhases(game, 61_000 + RESULTS_DWELL_MS)).toBe(false);
    });
});
