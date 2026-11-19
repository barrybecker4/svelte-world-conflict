import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { stepPhaseExpiry } from './phaseExpiry';

describe('stepPhaseExpiry', () => {
    const game = createNewGameRecord('boggle-expiry', 'Host', 2, PLAYER_COLORS, 60_000);
    activateGameFromLobby(game, 1_000_000);

    it('reloads once when playing timer expires', () => {
        game.boggle.phaseEndsAt = 1_000_000;
        const first = stepPhaseExpiry(
            game,
            { timerExpiredScheduled: false, resultsExpiredScheduled: false },
            1_000_000
        );
        expect(first.shouldReload).toBe(true);
        expect(first.timerExpiredScheduled).toBe(true);

        const second = stepPhaseExpiry(game, first, 1_000_000);
        expect(second.shouldReload).toBe(false);
    });

    it('reloads once when results dwell expires', () => {
        game.boggle.phase = 'RESULTS';
        game.boggle.phaseEndsAt = 1_000_000;
        const first = stepPhaseExpiry(
            game,
            { timerExpiredScheduled: false, resultsExpiredScheduled: false },
            1_000_000
        );
        expect(first.shouldReload).toBe(true);
        expect(first.resultsExpiredScheduled).toBe(true);
    });
});
