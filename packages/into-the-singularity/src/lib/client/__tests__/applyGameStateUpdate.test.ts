import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyGameStateUpdate } from '../applyGameStateUpdate';

const { updateGameStateMock, getStoreMock } = vi.hoisted(() => ({
    updateGameStateMock: vi.fn(),
    getStoreMock: vi.fn()
}));

vi.mock('#lib/stores/gameState.js', () => ({
    gameState: {},
    updateGameState: updateGameStateMock
}));

vi.mock('svelte/store', () => ({
    get: getStoreMock
}));

describe('applyGameStateUpdate', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getStoreMock.mockReturnValue(null);
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.resolve({ ok: true } as Response))
        );
    });

    it('sends reconnect and rate vote for active company once', async () => {
        const sendTimeRateVote = vi.fn(() => Promise.resolve());
        const onApplied = vi.fn();
        const setHasSentReconnect = vi.fn();

        applyGameStateUpdate({
            gameStateData: {
                companies: new Map([['c1', { id: 'c1', founderId: 'p1', status: 'active' }]])
            } as never,
            playerId: 'p1',
            gameId: 'g1',
            getHasSentReconnect: () => false,
            setHasSentReconnect,
            requestedTimeRate: 3,
            sendTimeRateVote,
            getCurrentCompany: () => null,
            onApplied
        });

        await Promise.resolve();

        expect(updateGameStateMock).toHaveBeenCalledTimes(1);
        expect(updateGameStateMock).toHaveBeenCalledWith(
            expect.anything(),
            'p1',
            'g1',
            expect.objectContaining({ lastUpdateAt: undefined })
        );
        expect(setHasSentReconnect).toHaveBeenCalledWith(true);
        expect(sendTimeRateVote).toHaveBeenCalledWith(3);
        expect(onApplied).toHaveBeenCalledWith(null);
    });
});
