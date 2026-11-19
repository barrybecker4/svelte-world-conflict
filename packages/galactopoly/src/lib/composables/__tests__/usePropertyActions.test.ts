import { describe, it, expect, vi, beforeEach } from 'vitest';
import { usePropertyActions } from '../usePropertyActions';
import * as apiHelpers from '../utils/apiHelpers';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';

const mockGameState = { gameId: 'g1', status: 'active' } as unknown as GalactopolyGameStateData;

vi.mock('../utils/apiHelpers', async importOriginal => {
    const actual = await importOriginal<typeof apiHelpers>();
    return {
        ...actual,
        createApiClient: vi.fn(),
        handleGameStateApiCall: vi.fn()
    };
});

describe('usePropertyActions', () => {
    const getGameId = () => 'game-1';
    const getPlayerId = () => 'player-1';
    const onGameStateUpdate = vi.fn();
    const onError = vi.fn();
    const onPropertySold = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(apiHelpers.handleGameStateApiCall).mockImplementation(
            async (call, _onError, onGameStateUpdate, _msg) => {
                const result = await call();
                if (result?.gameState) {
                    onGameStateUpdate(result.gameState);
                }
                return result;
            }
        );
        vi.mocked(apiHelpers.createApiClient).mockReturnValue({
            mortgageProperty: vi.fn().mockResolvedValue({ gameState: mockGameState }),
            buildColony: vi.fn().mockResolvedValue({ gameState: mockGameState }),
            buildCity: vi.fn().mockResolvedValue({ gameState: mockGameState }),
            sellBuilding: vi.fn().mockResolvedValue({ gameState: mockGameState }),
            sellPropertyToBank: vi.fn().mockResolvedValue({ gameState: mockGameState })
        } as any);
    });

    function getActions() {
        return usePropertyActions(getGameId, getPlayerId, {
            onGameStateUpdate,
            onError,
            onPropertySold
        });
    }

    it('handleMortgage calls api and onGameStateUpdate on success', async () => {
        const actions = getActions();
        await actions.handleMortgage(1);

        expect(apiHelpers.createApiClient).toHaveBeenCalledWith('game-1');
        const client = vi.mocked(apiHelpers.createApiClient).mock.results[0].value;
        expect(client.mortgageProperty).toHaveBeenCalledWith('player-1', 1, 'mortgage');
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
    });

    it('handleUnmortgage calls api and onGameStateUpdate on success', async () => {
        const actions = getActions();
        await actions.handleUnmortgage(1);

        const client = vi.mocked(apiHelpers.createApiClient).mock.results[0].value;
        expect(client.mortgageProperty).toHaveBeenCalledWith('player-1', 1, 'unmortgage');
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
    });

    it('handleBuildColony calls api and onGameStateUpdate on success', async () => {
        const actions = getActions();
        await actions.handleBuildColony(1);

        const client = vi.mocked(apiHelpers.createApiClient).mock.results[0].value;
        expect(client.buildColony).toHaveBeenCalledWith('player-1', 1);
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
    });

    it('handleBuildCity calls api and onGameStateUpdate on success', async () => {
        const actions = getActions();
        await actions.handleBuildCity(1);

        const client = vi.mocked(apiHelpers.createApiClient).mock.results[0].value;
        expect(client.buildCity).toHaveBeenCalledWith('player-1', 1);
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
    });

    it('handleSellBuilding calls api and onGameStateUpdate on success', async () => {
        const actions = getActions();
        await actions.handleSellBuilding(1);

        const client = vi.mocked(apiHelpers.createApiClient).mock.results[0].value;
        expect(client.sellBuilding).toHaveBeenCalledWith('player-1', 1);
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
    });

    it('handleSellProperty calls onPropertySold when result has gameState', async () => {
        const actions = getActions();
        await actions.handleSellProperty(1);

        const client = vi.mocked(apiHelpers.createApiClient).mock.results[0].value;
        expect(client.sellPropertyToBank).toHaveBeenCalledWith('player-1', 1);
        expect(onGameStateUpdate).toHaveBeenCalledWith(mockGameState);
        expect(onPropertySold).toHaveBeenCalled();
    });

    it('pendingBuildingActions prevents second handleBuildColony for same property while first is in flight', async () => {
        let resolveFirst: () => void;
        const firstCallPromise = new Promise<void>(resolve => {
            resolveFirst = resolve;
        });
        vi.mocked(apiHelpers.handleGameStateApiCall).mockImplementation(
            async (call, _onError, onGameStateUpdate, _msg) => {
                await firstCallPromise;
                const result = await call();
                if (result?.gameState) {
                    onGameStateUpdate(result.gameState);
                }
                return result;
            }
        );

        const client = {
            buildColony: vi.fn().mockResolvedValue({ gameState: mockGameState })
        };
        vi.mocked(apiHelpers.createApiClient).mockReturnValue(client as any);

        const actions = getActions();
        const p1 = actions.handleBuildColony(42);
        const p2 = actions.handleBuildColony(42);
        resolveFirst!();
        await Promise.all([p1, p2]);

        expect(client.buildColony).toHaveBeenCalledTimes(1);
    });
});
