import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useAuctionActions } from '../useAuctionActions';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { addEvent as addEventStore } from '#lib/client/stores/playerEventStore.js';

const mockGameState = { gameId: 'g1', status: 'active' } as unknown as GalactopolyGameStateData;
const mockPlayerEvent = { type: 'auction-bid', data: {} };

const createMockApiClient = () => ({
    placeAuctionBid: vi.fn().mockResolvedValue({ gameState: mockGameState, playerEvent: mockPlayerEvent }),
    passOnAuction: vi.fn().mockResolvedValue({ gameState: mockGameState, playerEvent: mockPlayerEvent }),
    endAuction: vi.fn().mockResolvedValue({ gameState: mockGameState })
});

vi.mock('#lib/client/gameController/GameApiClient.js', () => ({
    GameApiClient: vi.fn()
}));

vi.mock('#lib/client/stores/playerEventStore.js', () => ({
    addEvent: vi.fn()
}));

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return { ...actual, logger: { warn: vi.fn() } };
});

describe('useAuctionActions', () => {
    const getGameId = () => 'game-1';
    const getPlayerId = () => 'player-1';
    let onGameStateUpdate: ReturnType<typeof vi.fn<(gameState: GalactopolyGameStateData) => void>>;
    let onError: ReturnType<typeof vi.fn<(error: string) => void>>;
    let refreshIfOutOfDate: ReturnType<typeof vi.fn<(err: unknown) => Promise<boolean>>>;

    beforeEach(() => {
        vi.clearAllMocks();
        onGameStateUpdate = vi.fn<(gameState: GalactopolyGameStateData) => void>();
        onError = vi.fn<(error: string) => void>();
        refreshIfOutOfDate = vi.fn<(err: unknown) => Promise<boolean>>().mockResolvedValue(false);
        vi.mocked(GameApiClient).mockImplementation(function () {
            return createMockApiClient() as unknown as InstanceType<typeof GameApiClient>;
        });
    });

    function getActions() {
        return useAuctionActions(getGameId, getPlayerId, {
            onGameStateUpdate,
            onError,
            refreshIfOutOfDate
        });
    }

    it('handleAuctionBid calls placeAuctionBid and onGameStateUpdate and addEvent on success', async () => {
        const actions = getActions();
        await actions.handleAuctionBid(100);

        expect(GameApiClient).toHaveBeenCalledWith('game-1');
        const client = vi.mocked(GameApiClient).mock.results[0].value;
        expect(client.placeAuctionBid).toHaveBeenCalledWith('player-1', 100);
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
        expect(onError).toHaveBeenCalledWith('');
        expect(addEventStore).toHaveBeenCalledWith(mockPlayerEvent);
    });

    it('handleAuctionPass calls passOnAuction and onGameStateUpdate and addEvent on success', async () => {
        const actions = getActions();
        await actions.handleAuctionPass();

        const client = vi.mocked(GameApiClient).mock.results[0].value;
        expect(client.passOnAuction).toHaveBeenCalledWith('player-1');
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
        expect(addEventStore).toHaveBeenCalledWith(mockPlayerEvent);
    });

    it('handleEndAuction calls endAuction and onGameStateUpdate on success', async () => {
        const actions = getActions();
        await actions.handleEndAuction();

        const client = vi.mocked(GameApiClient).mock.results[0].value;
        expect(client.endAuction).toHaveBeenCalled();
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
    });

    it('handleAuctionBid calls onError and rethrows on failure', async () => {
        vi.mocked(GameApiClient).mockImplementation(function () {
            return {
                ...createMockApiClient(),
                placeAuctionBid: vi.fn().mockRejectedValue(new Error('Network error'))
            } as unknown as InstanceType<typeof GameApiClient>;
        });
        const actions = getActions();

        await expect(actions.handleAuctionBid(50)).rejects.toThrow('Network error');
        expect(refreshIfOutOfDate).toHaveBeenCalled();
        expect(onError).toHaveBeenCalledWith('Network error');
    });

    it('handleAuctionBid refreshes on version conflict and does not show error', async () => {
        refreshIfOutOfDate.mockResolvedValue(true);
        vi.mocked(GameApiClient).mockImplementation(function () {
            return {
                ...createMockApiClient(),
                placeAuctionBid: vi.fn().mockRejectedValue(new Error('Version conflict'))
            } as unknown as InstanceType<typeof GameApiClient>;
        });
        const actions = getActions();

        await actions.handleAuctionBid(50);

        expect(refreshIfOutOfDate).toHaveBeenCalled();
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError).toHaveBeenCalledWith('');
    });

    it('handleAuctionPass calls onError and rethrows on failure', async () => {
        vi.mocked(GameApiClient).mockImplementation(function () {
            return {
                ...createMockApiClient(),
                passOnAuction: vi.fn().mockRejectedValue(new Error('Server error'))
            } as unknown as InstanceType<typeof GameApiClient>;
        });
        const actions = getActions();

        await expect(actions.handleAuctionPass()).rejects.toThrow('Server error');
        expect(onError).toHaveBeenCalledWith('Server error');
    });

    it('handleEndAuction calls onError and does not rethrow on failure', async () => {
        vi.mocked(GameApiClient).mockImplementation(function () {
            return {
                ...createMockApiClient(),
                endAuction: vi.fn().mockRejectedValue(new Error('End failed'))
            } as unknown as InstanceType<typeof GameApiClient>;
        });
        const actions = getActions();

        await actions.handleEndAuction();

        expect(refreshIfOutOfDate).toHaveBeenCalled();
        expect(onError).toHaveBeenCalledWith('End failed');
        const { logger } = await import('multiplayer-framework/shared');
        expect(vi.mocked(logger.warn)).toHaveBeenCalled();
    });

    it('handleEndAuction refreshes on version conflict and does not show error', async () => {
        refreshIfOutOfDate.mockResolvedValue(true);
        vi.mocked(GameApiClient).mockImplementation(function () {
            return {
                ...createMockApiClient(),
                endAuction: vi.fn().mockRejectedValue(new Error('Version conflict'))
            } as unknown as InstanceType<typeof GameApiClient>;
        });
        const actions = getActions();

        await actions.handleEndAuction();

        expect(refreshIfOutOfDate).toHaveBeenCalled();
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError).toHaveBeenCalledWith('');
    });
});
