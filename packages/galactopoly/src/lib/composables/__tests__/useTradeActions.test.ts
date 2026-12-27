import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useTradeActions, type UseTradeActionsState } from '../useTradeActions';
import type { GalactopolyGameStateData, TradeOffer } from '#lib/game/entities/gameTypes.js';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';

const pendingTrade: TradeOffer = {
    id: 'trade-local',
    initiatorSlot: 0,
    recipientSlot: 1,
    initiatorProperties: [],
    recipientProperties: [3],
    initiatorMoney: 235,
    recipientMoney: 0,
    status: 'pending',
    createdAt: 1,
    lastUpdated: 1
};

const gameStateWithTrade = {
    gameId: 'g1',
    pendingTrades: [pendingTrade]
} as unknown as GalactopolyGameStateData;

const gameStateCleared = {
    gameId: 'g1',
    pendingTrades: []
} as unknown as GalactopolyGameStateData;

vi.mock('#lib/client/gameController/GameApiClient.js', () => ({
    GameApiClient: vi.fn()
}));

describe('useTradeActions', () => {
    let state: UseTradeActionsState;
    let onGameStateUpdate: ReturnType<typeof vi.fn<(gameState: GalactopolyGameStateData) => void>>;
    let onError: ReturnType<typeof vi.fn<(error: string) => void>>;
    let refreshIfOutOfDate: ReturnType<typeof vi.fn<(err: unknown) => Promise<boolean>>>;
    let rejectTrade: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        vi.clearAllMocks();
        state = {
            isOpen: true,
            tradeOffer: pendingTrade,
            selectedRecipientSlot: null,
            mode: 'view'
        };
        onGameStateUpdate = vi.fn();
        onError = vi.fn();
        refreshIfOutOfDate = vi.fn().mockResolvedValue(false);
        rejectTrade = vi.fn();
        vi.mocked(GameApiClient).mockImplementation(function () {
            return { rejectTrade, acceptTrade: vi.fn(), offerTrade: vi.fn(), negotiateTrade: vi.fn() } as any;
        });
    });

    function getActions() {
        return useTradeActions(() => 'game-1', () => '1', () => gameStateWithTrade, state, {
            onGameStateUpdate,
            onError,
            refreshIfOutOfDate
        });
    }

    it('closes the trade UI after a successful reject that clears the offer', async () => {
        rejectTrade.mockResolvedValue({ success: true, gameState: gameStateCleared });
        const actions = getActions();

        await actions.handleTradeReject('trade-local');

        expect(rejectTrade).toHaveBeenCalledWith('1', 'trade-local');
        expect(onGameStateUpdate).toHaveBeenCalledWith(gameStateCleared);
        expect(state.isOpen).toBe(false);
        expect(state.tradeOffer).toBeNull();
        expect(onError).toHaveBeenCalledWith('');
    });

    it('keeps the dialog open when reject returns success but the trade id is still pending (issue #558)', async () => {
        rejectTrade.mockResolvedValue({ success: true, gameState: gameStateWithTrade });
        const actions = getActions();

        await actions.handleTradeReject('trade-local');

        expect(state.isOpen).toBe(true);
        expect(state.tradeOffer).toEqual(pendingTrade);
        expect(onError).toHaveBeenCalledWith('Trade offer is still pending. Please try again.');
    });
});
