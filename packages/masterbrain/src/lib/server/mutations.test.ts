import { describe, expect, it } from 'vitest';
import { createInitialMasterbrain, lockSecret, setSecretDraft, submitGuess } from '$lib/game/logic';
import type { GameRecord, Player } from '$lib/game/types';
import { mutationGuess } from './mutations';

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
        masterbrain: createInitialMasterbrain(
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
        masterbrain: lockSecret(setSecretDraft(game.masterbrain, [0, 1, 2, 3]), 1_000_000)
    };
}

describe('mutationGuess when the match ends', () => {
    it('returns the finished game when a guess arrives after completion', () => {
        let game = withSecret(makeGame([1]));
        game = submitGuess(game, 1, [0, 1, 2, 3], 1_000_000);
        game = {
            ...game,
            status: 'COMPLETED',
            masterbrain: { ...game.masterbrain, winnerSlotIndex: 1 }
        };

        const next = mutationGuess(game, 1, [3, 2, 1, 0], 1_000_002);

        expect(next.status).toBe('COMPLETED');
        expect(next.masterbrain.boards[0].pending).toEqual(game.masterbrain.boards[0].pending);
    });

    it('does not throw when deadline scoring finishes the match before the new guess', () => {
        let game = withSecret(makeGame([1, 2]));
        game = submitGuess(game, 2, [0, 1, 2, 3], 1_000_000);

        const next = mutationGuess(game, 1, [3, 2, 1, 0], 1_010_000);

        expect(next.status).toBe('COMPLETED');
        expect(next.masterbrain.winnerSlotIndex).toBe(2);
        expect(next.masterbrain.boards.find(b => b.slotIndex === 1)?.pending).toBeNull();
        expect(next.masterbrain.boards.find(b => b.slotIndex === 1)?.guesses).toHaveLength(0);
    });
});
