import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { beginPlayingPhase } from './phases';
import { redactGameForApi } from './redact';
import { PLAYER_COLORS } from './constants';

describe('redact', () => {
    it('masks other players words during playing', () => {
        const game = createNewGameRecord('boggle-test', 'A', 2, PLAYER_COLORS, 60_000);
        beginPlayingPhase(game, 1_000);
        game.status = 'ACTIVE';
        game.boggle.wordsBySlot = { '0': ['CAT'], '1': ['DOG'] };

        const for0 = redactGameForApi(game, 0);
        expect(for0.boggle.wordsBySlot['0']).toEqual(['CAT']);
        expect(for0.boggle.wordsBySlot['1']).toEqual({ wordCount: 1 });

        const broadcast = redactGameForApi(game, null);
        expect(broadcast.boggle.wordsBySlot['0']).toEqual({ wordCount: 1 });
    });
});
