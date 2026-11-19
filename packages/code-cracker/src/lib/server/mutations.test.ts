import { describe, expect, it } from 'vitest';
import { createInitialCodeCracker, lockSecret, setSecretDraft, submitGuess } from '#lib/game/logic.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import { mutationGuess, mutationResign } from './mutations';

function makeGame(guesserSlots: number[]): GameRecord {
    const players: Player[] = [
        {
            slotIndex: 0,
            name: 'Master',
            color: '#ef4444',
            isAI: false,
            role: 'master'
        },
        ...guesserSlots.map(slotIndex => ({
            slotIndex,
            name: `G${slotIndex}`,
            color: '#3b82f6',
            isAI: false,
            role: 'guesser' as const
        }))
    ];
    const now = 1_000_000;
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players,
        codeCracker: createInitialCodeCracker(
            { positions: 4, numColors: 4, maxGuesses: 8, autoScoreSeconds: 10 },
            guesserSlots
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0
    };
}

function withSecret(game: GameRecord): GameRecord {
    return {
        ...game,
        codeCracker: lockSecret(setSecretDraft(game.codeCracker, [0, 1, 2, 3]), 1_000_000)
    };
}

describe('mutationGuess when the match ends', () => {
    it('returns the finished game when a guess arrives after completion', () => {
        let game = withSecret(makeGame([1]));
        game = submitGuess(game, 1, [0, 1, 2, 3], 1_000_000);
        game = {
            ...game,
            status: 'COMPLETED',
            codeCracker: { ...game.codeCracker, winnerSlotIndex: 1 }
        };

        const next = mutationGuess(game, 1, [3, 2, 1, 0], 1_000_002);

        expect(next.status).toBe('COMPLETED');
        expect(next.codeCracker.boards[0].pending).toEqual(game.codeCracker.boards[0].pending);
    });

    it('does not throw when deadline scoring finishes the match before the new guess', () => {
        let game = withSecret(makeGame([1, 2]));
        game = submitGuess(game, 2, [0, 1, 2, 3], 1_000_000);

        const next = mutationGuess(game, 1, [3, 2, 1, 0], 1_010_000);

        expect(next.status).toBe('COMPLETED');
        expect(next.codeCracker.winnerSlotIndex).toBe(2);
        expect(next.codeCracker.boards.find(b => b.slotIndex === 1)?.pending).toBeNull();
        expect(next.codeCracker.boards.find(b => b.slotIndex === 1)?.guesses).toHaveLength(0);
    });
});

describe('mutationResign', () => {
    it('leaves a finished match unchanged', () => {
        let game = withSecret(makeGame([1]));
        game = {
            ...game,
            status: 'COMPLETED',
            codeCracker: { ...game.codeCracker, winnerSlotIndex: 1, noWinner: false }
        };
        const next = mutationResign(game, 1, 1_000_200);
        expect(next).toBe(game);
    });
});
