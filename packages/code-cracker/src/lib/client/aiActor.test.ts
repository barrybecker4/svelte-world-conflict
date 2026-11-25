import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialCodeCracker, lockSecret, setSecretDraft } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { scheduleAiGuesses } from './aiActor';

const guess = vi.fn();

vi.mock('#lib/client/GameApiClient.js', () => ({
    GameApiClient: class {
        guess = guess;
    }
}));

function activeGame(): GameRecord {
    const now = 1_000_000;
    const game: GameRecord = {
        gameId: 'g1',
        status: 'ACTIVE',
        players: [
            {
                slotIndex: 0,
                name: 'Master',
                color: '#ef4444',
                isAI: false,
                role: 'master'
            },
            {
                slotIndex: 1,
                name: 'AI',
                color: '#3b82f6',
                isAI: true,
                role: 'guesser',
                aiDifficulty: 'easy'
            }
        ],
        codeCracker: createInitialCodeCracker(
            { positions: 4, numColors: 4, maxGuesses: 8, aiThinkDelaySeconds: 2 },
            [1]
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0
    };
    return {
        ...game,
        codeCracker: lockSecret(setSecretDraft(game.codeCracker, [0, 1, 2, 3]), now)
    };
}

describe('scheduleAiGuesses', () => {
    afterEach(() => {
        vi.useRealTimers();
        guess.mockReset();
    });

    it('cancels a pending AI guess when the match is no longer active', () => {
        vi.useFakeTimers();
        const timers = new Map<number, ReturnType<typeof setTimeout>>();
        const game = activeGame();

        scheduleAiGuesses(game, game.gameId, game.hostSlotIndex, timers);
        expect(timers.size).toBe(1);

        scheduleAiGuesses({ ...game, status: 'COMPLETED' }, game.gameId, game.hostSlotIndex, timers);
        expect(timers.size).toBe(0);

        vi.advanceTimersByTime(3_000);
        expect(guess).not.toHaveBeenCalled();
    });

    it('submits after exactly the configured think delay (#430)', () => {
        vi.useFakeTimers();
        guess.mockResolvedValue(undefined);
        const timers = new Map<number, ReturnType<typeof setTimeout>>();
        const game = activeGame();
        game.codeCracker.options.aiThinkDelaySeconds = 10;

        scheduleAiGuesses(game, game.gameId, game.hostSlotIndex, timers);
        vi.advanceTimersByTime(9_999);
        expect(guess).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(guess).toHaveBeenCalledTimes(1);
    });
});
