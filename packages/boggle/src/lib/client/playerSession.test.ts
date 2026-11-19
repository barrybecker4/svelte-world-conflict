import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { canSubmitWords, isWordEntryClosedError } from './playerSession';

describe('playerSession helpers', () => {
    const game = createNewGameRecord('boggle-session', 'Host', 2, PLAYER_COLORS, 60_000);
    activateGameFromLobby(game, 1_000_000);

    it('detects word-entry closed API errors', () => {
        expect(isWordEntryClosedError('Time is up')).toBe(true);
        expect(isWordEntryClosedError('Invalid word')).toBe(false);
    });

    it('allows submissions only during an active playing phase', () => {
        expect(canSubmitWords(game, 0, 1_000_000)).toBe(true);
        expect(canSubmitWords(game, null, 1_000_000)).toBe(false);
        game.boggle.phaseEndsAt = 1_000_000;
        expect(canSubmitWords(game, 0, 1_000_000)).toBe(false);
    });
});
