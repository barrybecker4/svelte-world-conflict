import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    fetchWithConflictRetry: vi.fn(),
    syncLocalVoteBeforeRetry: vi.fn(),
    logger: {
        error: vi.fn()
    }
}));

vi.mock('#lib/utils/fetchWithConflictRetry.js', () => ({
    fetchWithConflictRetry: mocks.fetchWithConflictRetry
}));

vi.mock('#lib/composables/timeRateHelpers.js', async importOriginal => {
    const original = await importOriginal<typeof import('../timeRateHelpers')>();
    return {
        ...original,
        syncLocalVoteBeforeRetry: mocks.syncLocalVoteBeforeRetry
    };
});

vi.mock('multiplayer-framework/shared', () => ({
    logger: mocks.logger
}));

import type { GameState } from '#lib/game/types.js';
import { useTimeRate } from '../useTimeRate';

describe('useTimeRate', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.stubGlobal(
            'HTMLInputElement',
            class HTMLInputElement {
                value: string;

                constructor(value = '') {
                    this.value = value;
                }
            }
        );
        mocks.fetchWithConflictRetry.mockReset();
        mocks.syncLocalVoteBeforeRetry.mockReset();
        mocks.logger.error.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('debounces rapid input changes into one vote request', async () => {
        const playerVotes = new Map<string, number>();
        const gameState = {
            config: { maxTimeRate: 10 },
            timeControl: {
                playerVotes,
                calculateActualRate: () => 1
            }
        };

        const context = {
            getGameId: () => 'game-1',
            getPlayerId: () => 'player-1',
            getGameState: () => gameState as never,
            getPlayers: () => [],
            getRequestedTimeRate: () => 1,
            setRequestedTimeRate: vi.fn(),
            incrementVoteUpdateCounter: vi.fn()
        };

        mocks.fetchWithConflictRetry.mockResolvedValue({
            ok: true
        });

        const subject = useTimeRate(context);
        const firstInput = new HTMLInputElement();
        firstInput.value = '2';
        const secondInput = new HTMLInputElement();
        secondInput.value = '3';
        const firstEvent = { target: firstInput } as unknown as Event;
        const secondEvent = { target: secondInput } as unknown as Event;
        subject.handleTimeRateChange(firstEvent);
        subject.handleTimeRateChange(secondEvent);

        await vi.advanceTimersByTimeAsync(300);

        expect(mocks.fetchWithConflictRetry).toHaveBeenCalledTimes(1);
        const [, requestInit] = mocks.fetchWithConflictRetry.mock.calls[0];
        expect(requestInit).toMatchObject({
            method: 'POST'
        });
        expect(context.setRequestedTimeRate).toHaveBeenLastCalledWith(3);
    });

    it('ignores AbortError and does not log it as failure', async () => {
        const context = {
            getGameId: () => 'game-1',
            getPlayerId: () => 'player-1',
            getGameState: () =>
                ({
                    config: { maxTimeRate: 10 },
                    timeControl: {
                        playerVotes: new Map<string, number>(),
                        calculateActualRate: () => 1
                    }
                }) as never,
            getPlayers: () => [],
            getRequestedTimeRate: () => 1,
            setRequestedTimeRate: vi.fn(),
            incrementVoteUpdateCounter: vi.fn()
        };

        const abortError = new Error('aborted');
        abortError.name = 'AbortError';
        mocks.fetchWithConflictRetry.mockRejectedValue(abortError);

        const subject = useTimeRate(context);
        await subject.sendTimeRateVote(4);

        expect(mocks.logger.error).not.toHaveBeenCalled();
    });

    it('uses serverActualTimeRate for display when present on game state', () => {
        const gameStateStub = {
            config: { maxTimeRate: 10 },
            serverActualTimeRate: 5.5,
            timeControl: {
                playerVotes: new Map<string, number>([
                    ['p1', 10],
                    ['p2', 1]
                ]),
                calculateActualRate: () => 99
            }
        } as unknown as GameState;

        const context = {
            getGameId: () => 'game-1',
            getPlayerId: () => 'p1',
            getGameState: () => gameStateStub,
            getPlayers: () => [],
            getRequestedTimeRate: () => 10,
            setRequestedTimeRate: vi.fn(),
            incrementVoteUpdateCounter: vi.fn()
        };

        const subject = useTimeRate(context);
        expect(subject.computeActualTimeRate()).toBe(5.5);
    });
});
