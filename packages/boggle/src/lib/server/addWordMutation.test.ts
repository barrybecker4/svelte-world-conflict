import { describe, expect, it, vi, beforeEach } from 'vitest';
import { mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { setDictionaryForTests } from '#lib/game/dictionary.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyAddWordMutation, mutateAddWord } from './addWordMutation';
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

describe('applyAddWordMutation', () => {
    beforeEach(() => {
        setDictionaryForTests(['CAT', 'CAR', 'TOP', 'RAT', 'STAR', 'CATS']);
    });

    it('rejects duplicate words', () => {
        const game = playingGame(1000);
        game.boggle.wordsBySlot['0'] = ['CAT'];
        expect(applyAddWordMutation(game, 0, 'cat', Date.now())).toEqual({
            ok: false,
            reason: 'Already submitted'
        });
    });
});

describe('add-word via mutateGameRecordWithRetry', () => {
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

        const outcome = await mutateGameRecordWithRetry({
            storage: { loadGame, saveGame },
            gameId: 'boggle-add-word',
            apply: (game, now) => applyAddWordMutation(game, 0, 'cat', now)
        });

        expect(outcome).toMatchObject({ kind: 'success', data: 'CAT' });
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

        const outcome = await mutateGameRecordWithRetry({
            storage: { loadGame, saveGame },
            gameId: 'boggle-add-word',
            maxAttempts: 3,
            apply: (game, now) => applyAddWordMutation(game, 0, 'cat', now)
        });

        expect(outcome).toEqual({
            kind: 'error',
            status: 409,
            error: 'conflict',
            expectedLastUpdateAt: 1000,
            actualLastUpdateAt: 2000
        });
        expect(saveGame).toHaveBeenCalledTimes(3);
    });

    it('rejects duplicate words without saving', async () => {
        const game = playingGame(1000);
        game.boggle.wordsBySlot['0'] = ['CAT'];
        const loadGame = vi.fn().mockResolvedValue(structuredClone(game));
        const saveGame = vi.fn();

        const outcome = await mutateGameRecordWithRetry({
            storage: { loadGame, saveGame },
            gameId: 'boggle-add-word',
            apply: (game, now) => applyAddWordMutation(game, 0, 'cat', now)
        });

        expect(outcome).toEqual({ kind: 'rejected', reason: 'Already submitted' });
        expect(saveGame).not.toHaveBeenCalled();
    });
});

describe('concurrent / rapid add-word submissions', () => {
    beforeEach(() => {
        setDictionaryForTests(['CAT', 'CAR', 'TOP', 'RAT', 'STAR', 'CATS', 'ARE', 'TO', 'POT']);
    });

    function createContendedStore(initial: GameRecord, saveDelayMs = 15) {
        let stored = structuredClone(initial);
        let versionClock = stored.lastUpdateAt;

        return {
            async loadGame() {
                return structuredClone(stored);
            },
            async saveGame(game: GameRecord, expectedLastUpdateAt?: number) {
                await new Promise(resolve => setTimeout(resolve, saveDelayMs));
                if (expectedLastUpdateAt !== undefined && stored.lastUpdateAt !== expectedLastUpdateAt) {
                    throw new VersionConflictError(
                        'boggle-add-word',
                        expectedLastUpdateAt,
                        stored.lastUpdateAt,
                        'Game was modified by another request. Please retry.'
                    );
                }
                versionClock += 1;
                stored = structuredClone(game);
                stored.lastUpdateAt = versionClock;
                game.lastUpdateAt = versionClock;
            },
            snapshot() {
                return structuredClone(stored);
            }
        };
    }

    it('saves every concurrent word from multiple players without a 409', async () => {
        const storage = createContendedStore(playingGame(1000));
        const submissions = [
            { slot: 0, word: 'cat' },
            { slot: 1, word: 'star' },
            { slot: 0, word: 'car' },
            { slot: 1, word: 'top' },
            { slot: 0, word: 'cats' },
            { slot: 1, word: 'rat' }
        ];

        const outcomes = await Promise.all(
            submissions.map(({ slot, word }) =>
                mutateAddWord(storage, 'boggle-add-word', slot, word)
            )
        );

        expect(outcomes.every(outcome => outcome.kind === 'success')).toBe(true);

        const finalGame = storage.snapshot();
        expect(finalGame.boggle.wordsBySlot['0']?.slice().sort()).toEqual(['CAR', 'CAT', 'CATS']);
        expect(finalGame.boggle.wordsBySlot['1']?.slice().sort()).toEqual(['RAT', 'STAR', 'TOP']);
    });

    it('saves a rapid burst from one player without dropping words', async () => {
        const storage = createContendedStore(playingGame(1000), 8);
        const words = ['cat', 'car', 'top', 'rat', 'cats'];

        const outcomes = await Promise.all(
            words.map(word => mutateAddWord(storage, 'boggle-add-word', 0, word))
        );

        expect(outcomes.every(outcome => outcome.kind === 'success')).toBe(true);
        expect(storage.snapshot().boggle.wordsBySlot['0']?.slice().sort()).toEqual([
            'CAR',
            'CAT',
            'CATS',
            'RAT',
            'TOP'
        ]);
    });
});
