import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createNewGameRecord } from '$lib/game/initialState';
import { activateGameFromLobby } from '$lib/game/startFromLobby';
import { PLAYER_COLORS } from '$lib/game/constants';
import { setDictionaryForTests } from '$lib/game/dictionary';
import type { GameRecord } from '$lib/game/types';
import { addWordWithRetry } from './addWordWithRetry';
import { VersionConflictError } from './GameStorage';

const GRID = [
    ['C', 'A', 'T', 'S'],
    ['A', 'R', 'E', 'D'],
    ['T', 'O', 'P', 'S'],
    ['Qu', 'I', 'Z', 'X']
];

function playingGame(lastUpdateAt: number): GameRecord {
    const game = createNewGameRecord('boggle-add-word', 'Host', 2, PLAYER_COLORS, 180_000);
    game.players[1] = { ...game.players[1]!, name: 'Friend' };
    activateGameFromLobby(game, lastUpdateAt);
    game.boggle.grid = GRID.map(row => [...row]);
    game.boggle.phaseEndsAt = Date.now() + 180_000;
    game.lastUpdateAt = lastUpdateAt;
    return game;
}

describe('addWordWithRetry', () => {
    beforeEach(() => {
        setDictionaryForTests(['CAT', 'CAR', 'TOP', 'RAT', 'STAR', 'CATS']);
    });

    it('retries after VersionConflictError and saves the word', async () => {
        const v1 = playingGame(1000);
        const v2 = playingGame(2000);
        v2.boggle.wordsBySlot['1'] = ['STAR'];

        const loadGame = vi
            .fn()
            .mockResolvedValueOnce(structuredClone(v1))
            .mockResolvedValueOnce(structuredClone(v2));
        const saveGame = vi
            .fn()
            .mockRejectedValueOnce(new VersionConflictError('boggle-add-word', 1000, 2000, 'conflict'))
            .mockResolvedValueOnce(undefined);

        const outcome = await addWordWithRetry({ loadGame, saveGame }, 'boggle-add-word', 0, 'cat');

        expect(outcome).toMatchObject({ kind: 'success', word: 'CAT' });
        if (outcome.kind !== 'success') return;

        expect(outcome.game.boggle.wordsBySlot['0']).toEqual(['CAT']);
        expect(outcome.game.boggle.wordsBySlot['1']).toEqual(['STAR']);
        expect(loadGame).toHaveBeenCalledTimes(2);
        expect(saveGame).toHaveBeenCalledTimes(2);
        expect(saveGame).toHaveBeenLastCalledWith(
            expect.objectContaining({ lastUpdateAt: 2000 }),
            2000
        );
    });

    it('returns 409 when retries are exhausted', async () => {
        const game = playingGame(1000);
        const loadGame = vi.fn().mockImplementation(() => Promise.resolve(structuredClone(game)));
        const saveGame = vi
            .fn()
            .mockRejectedValue(new VersionConflictError('boggle-add-word', 1000, 2000, 'conflict'));

        const outcome = await addWordWithRetry({ loadGame, saveGame }, 'boggle-add-word', 0, 'cat', 3);

        expect(outcome).toEqual({ kind: 'error', status: 409, error: 'conflict' });
        expect(saveGame).toHaveBeenCalledTimes(3);
    });

    it('rejects duplicate words without saving', async () => {
        const game = playingGame(1000);
        game.boggle.wordsBySlot['0'] = ['CAT'];
        const loadGame = vi.fn().mockResolvedValue(structuredClone(game));
        const saveGame = vi.fn();

        const outcome = await addWordWithRetry({ loadGame, saveGame }, 'boggle-add-word', 0, 'cat');

        expect(outcome).toEqual({ kind: 'rejected', reason: 'Already submitted' });
        expect(saveGame).not.toHaveBeenCalled();
    });
});
