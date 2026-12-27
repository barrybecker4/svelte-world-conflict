import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';
import { useGameLoad } from '../useGameLoad';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { clearEvents, playerEvents } from '#lib/client/stores/playerEventStore.js';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';

vi.mock('#lib/client/gameController/GameApiClient.js', () => ({
    GameApiClient: vi.fn()
}));

vi.mock('#lib/client/stores/pendingOpeningPresentation.js', () => ({
    stashOpeningPresentation: vi.fn()
}));

describe('useGameLoad event history', () => {
    const setGameState = vi.fn();
    const setLoading = vi.fn();
    const setError = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        clearEvents();
    });

    afterEach(() => {
        clearEvents();
    });

    it('hydrates the event log from persisted playerEventHistory on first load', async () => {
        const gameState = {
            gameId: 'gp-1',
            status: 'ACTIVE',
            playerEventHistory: [
                {
                    id: 'pe-1',
                    timestamp: 1,
                    playerSlotIndex: 0,
                    playerName: 'Ada',
                    playerToken: 'rocket',
                    eventType: 'roll-dice',
                    message: 'Ada rolled 3 and 4'
                },
                {
                    id: 'pe-2',
                    timestamp: 2,
                    playerSlotIndex: 0,
                    playerName: 'Ada',
                    playerToken: 'rocket',
                    eventType: 'buy-property',
                    message: 'Ada bought Pluto'
                }
            ]
        } as unknown as GalactopolyGameStateData;

        vi.mocked(GameApiClient).mockImplementation(function () {
            return {
                getGameState: vi.fn().mockResolvedValue({
                    status: 'ACTIVE',
                    gameState
                })
            } as unknown as InstanceType<typeof GameApiClient>;
        });

        const { loadGame } = useGameLoad(() => 'gp-1', { setGameState, setLoading, setError });
        await loadGame();

        expect(setGameState).toHaveBeenCalledWith(gameState);
        const events = get(playerEvents);
        expect(events.map(e => e.message)).toEqual(['Ada rolled 3 and 4', 'Ada bought Pluto']);
        expect(events.every(e => e.isNew === false)).toBe(true);
    });

    it('does not clear restored events on subsequent refreshes', async () => {
        const gameState = {
            gameId: 'gp-1',
            status: 'ACTIVE',
            playerEventHistory: [
                {
                    id: 'pe-1',
                    timestamp: 1,
                    playerSlotIndex: 0,
                    playerName: 'Ada',
                    playerToken: 'rocket',
                    eventType: 'roll-dice',
                    message: 'Ada rolled doubles'
                }
            ]
        } as unknown as GalactopolyGameStateData;

        const getGameState = vi.fn().mockResolvedValue({ status: 'ACTIVE', gameState });
        vi.mocked(GameApiClient).mockImplementation(function () {
            return { getGameState } as unknown as InstanceType<typeof GameApiClient>;
        });

        const { loadGame } = useGameLoad(() => 'gp-1', { setGameState, setLoading, setError });
        await loadGame();
        expect(get(playerEvents)).toHaveLength(1);

        // Simulate a live event after hydrate, then a refresh (version conflict path)
        const { addEvent } = await import('#lib/client/stores/playerEventStore.js');
        addEvent({
            id: 'live-1',
            timestamp: 9,
            playerSlotIndex: 1,
            playerName: 'Bob',
            playerToken: 'alien',
            eventType: 'pay-rent',
            message: 'Bob paid rent'
        });

        await loadGame();
        expect(get(playerEvents).map(e => e.id)).toEqual(['live-1', 'pe-1']);
    });
});
