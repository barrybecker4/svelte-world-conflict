/**
 * Unit tests for TurnManager
 * Tests turn transitions, banner management, region queries, and replay banners
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import { TurnManager } from './TurnManager';
import type { GameStateData, Player } from '#lib/game/entities/gameTypes.js';

function createPlayer(slotIndex: number, name: string): Player {
    return {
        slotIndex,
        name,
        color: `#${String(slotIndex).repeat(6).slice(0, 6)}`,
        isAI: false
    };
}

function createGameState(options: {
    currentPlayerSlot?: number;
    players?: Player[];
    ownersByRegion?: Record<number, number>;
    soldiersByRegion?: Record<number, { i: number }[]>;
    endResult?: Player | 'DRAWN_GAME' | null;
    turnNumber?: number;
}): GameStateData {
    return {
        id: 1,
        gameId: 'test-game',
        turnNumber: options.turnNumber ?? 1,
        currentPlayerSlot: options.currentPlayerSlot ?? 0,
        players: options.players ?? [createPlayer(0, 'Alice'), createPlayer(1, 'Bob')],
        regions: [],
        movesRemaining: 3,
        maxTurns: 10,
        ownersByRegion: options.ownersByRegion ?? {},
        soldiersByRegion: options.soldiersByRegion ?? {},
        templesByRegion: {},
        faithByPlayer: { 0: 0, 1: 0 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        rngSeed: 'test-seed',
        endResult: options.endResult
    };
}

const players = [createPlayer(0, 'Alice'), createPlayer(1, 'Bob')];

/** Helper: call transitionToPlayer and advance fake timers so the promise resolves */
async function transitionAndSettle(tm: TurnManager, slotIndex: number, gameState: GameStateData): Promise<void> {
    const promise = tm.transitionToPlayer(slotIndex, gameState);
    // Flush the 0ms microtask-yield + 100ms settle timer
    await vi.advanceTimersByTimeAsync(200);
    await promise;
}

describe('TurnManager', () => {
    let tm: TurnManager;

    beforeEach(() => {
        vi.useFakeTimers();
        tm = new TurnManager();
    });

    afterEach(() => {
        tm.reset();
        vi.useRealTimers();
    });

    describe('initialize', () => {
        it('should set up current player from game state', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const state = get(tm.state);
            expect(state.currentPlayerIndex).toBe(0);
            expect(state.previousPlayerIndex).toBeNull();
        });

        it('should find correct array index when slots do not match array positions', () => {
            const reorderedPlayers = [createPlayer(1, 'Bob'), createPlayer(0, 'Alice')];
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, reorderedPlayers);

            const state = get(tm.state);
            // Alice (slot 0) is at array index 1
            expect(state.currentPlayerIndex).toBe(1);
        });

        it('should default to index 0 for unknown slot', () => {
            const gameState = createGameState({ currentPlayerSlot: 99 });
            tm.initialize(gameState, players);

            const state = get(tm.state);
            expect(state.currentPlayerIndex).toBe(0);
        });

        it('should not show banner on initialize', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
            expect(state.bannerComplete).toBe(true);
            expect(state.isTransitioning).toBe(false);
        });

        it('should set game data store', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const data = get(tm.gameData);
            expect(data).toBe(gameState);
        });

        it('should set player list store', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const playerList = get(tm.playerList);
            expect(playerList).toEqual(players);
        });
    });

    describe('derived stores', () => {
        it('currentPlayer should reflect current player index', () => {
            const gameState = createGameState({ currentPlayerSlot: 1 });
            tm.initialize(gameState, players);

            expect(get(tm.currentPlayer)).toEqual(players[1]);
        });

        it('previousPlayer should be null after initialize', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            expect(get(tm.previousPlayer)).toBeNull();
        });

        it('shouldShowBanner should be false initially', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            expect(get(tm.shouldShowBanner)).toBe(false);
        });

        it('shouldHighlightRegions should be true after initialize (no endResult)', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            expect(get(tm.shouldHighlightRegions)).toBe(true);
        });

        it('shouldHighlightRegions should be false when game has ended', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                endResult: players[0]
            });
            tm.initialize(gameState, players);

            expect(get(tm.shouldHighlightRegions)).toBe(false);
        });

        it('shouldShowReplayBanner should be false initially', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            expect(get(tm.shouldShowReplayBanner)).toBe(false);
        });
    });

    describe('transitionToPlayer', () => {
        it('should transition to a new player and show banner', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const newGameState = createGameState({ currentPlayerSlot: 1 });
            await transitionAndSettle(tm, 1, newGameState);

            const state = get(tm.state);
            expect(state.currentPlayerIndex).toBe(1);
            expect(state.showBanner).toBe(true);
            expect(state.bannerComplete).toBe(false);
        });

        it('should set previousPlayerIndex on new turn', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const newGameState = createGameState({ currentPlayerSlot: 1 });
            await transitionAndSettle(tm, 1, newGameState);

            const state = get(tm.state);
            expect(state.previousPlayerIndex).toBe(0);
        });

        it('should not show banner when transitioning to same player', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const newGameState = createGameState({ currentPlayerSlot: 0 });
            await transitionAndSettle(tm, 0, newGameState);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
            expect(state.bannerComplete).toBe(true);
        });

        it('should auto-complete banner after timeout on new turn', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const newGameState = createGameState({ currentPlayerSlot: 1 });
            await transitionAndSettle(tm, 1, newGameState);

            // Banner should be showing
            expect(get(tm.state).showBanner).toBe(true);

            // Advance past auto-complete timeout (BANNER_TIME=2000 + 200ms buffer)
            await vi.advanceTimersByTimeAsync(2200);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
            expect(state.bannerComplete).toBe(true);
            expect(state.isTransitioning).toBe(false);
        });

        it('should update game state store', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const newGameState = createGameState({ currentPlayerSlot: 1, turnNumber: 2 });
            await transitionAndSettle(tm, 1, newGameState);

            expect(get(tm.gameData)).toBe(newGameState);
        });
    });

    describe('showInitialTurnBanner', () => {
        it('should show banner when it is the local player turn', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const promise = tm.showInitialTurnBanner(0);

            const state = get(tm.state);
            expect(state.showBanner).toBe(true);
            expect(state.bannerComplete).toBe(false);
            expect(state.isTransitioning).toBe(true);

            // Complete the banner via auto-complete
            await vi.advanceTimersByTimeAsync(2200);
            await promise;
        });

        it('should not show banner when it is not the local player turn', async () => {
            const gameState = createGameState({ currentPlayerSlot: 1 });
            tm.initialize(gameState, players);

            await tm.showInitialTurnBanner(0);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
        });

        it('should not show banner when game state is null', async () => {
            // Don't initialize - game state is null
            await tm.showInitialTurnBanner(0);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
        });

        it('should resolve after banner auto-completes', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            let resolved = false;
            const promise = tm.showInitialTurnBanner(0).then(() => {
                resolved = true;
            });

            expect(resolved).toBe(false);

            // Auto-complete fires after BANNER_TIME + 100
            await vi.advanceTimersByTimeAsync(2200);
            await promise;

            expect(resolved).toBe(true);
        });

        it('should resolve when onBannerComplete is called manually', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            let resolved = false;
            const promise = tm.showInitialTurnBanner(0).then(() => {
                resolved = true;
            });

            expect(resolved).toBe(false);

            // Manually complete the banner (simulating animation end)
            tm.onBannerComplete();
            // Let the microtask queue flush
            await vi.advanceTimersByTimeAsync(0);
            await promise;

            expect(resolved).toBe(true);
        });
    });

    describe('onBannerComplete', () => {
        it('should hide banner and complete transition', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            tm.showBanner();
            tm.onBannerComplete();

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
            expect(state.bannerComplete).toBe(true);
            expect(state.isTransitioning).toBe(false);
        });
    });

    describe('showBanner / hideBanner', () => {
        it('showBanner should activate banner state', () => {
            tm.showBanner();

            const state = get(tm.state);
            expect(state.showBanner).toBe(true);
            expect(state.bannerComplete).toBe(false);
        });

        it('hideBanner should deactivate banner state', () => {
            tm.showBanner();
            tm.hideBanner();

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
            expect(state.bannerComplete).toBe(true);
        });
    });

    describe('enableHighlighting', () => {
        it('should force all transition/banner flags to complete', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Simulate mid-transition state
            tm.showBanner();

            tm.enableHighlighting();

            const state = get(tm.state);
            expect(state.isTransitioning).toBe(false);
            expect(state.bannerComplete).toBe(true);
            expect(state.showBanner).toBe(false);
        });
    });

    describe('updateGameState', () => {
        it('should update game data store without affecting turn state', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const newGameState = createGameState({ currentPlayerSlot: 1 });
            tm.updateGameState(newGameState);

            // Game data updated
            expect(get(tm.gameData)).toBe(newGameState);

            // Turn state unchanged (still player 0)
            const state = get(tm.state);
            expect(state.currentPlayerIndex).toBe(0);
        });
    });

    describe('updatePlayerSlotTracking', () => {
        it('should update previous slot without showing a banner', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            tm.updatePlayerSlotTracking(1);

            // No banner shown
            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
        });

        it('should make next transition to same slot not detect as new turn', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Track that slot 1 is now current
            tm.updatePlayerSlotTracking(1);

            // Transition to slot 1 - should NOT be a new turn since we tracked it
            const newGameState = createGameState({ currentPlayerSlot: 1 });
            await transitionAndSettle(tm, 1, newGameState);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
        });
    });

    describe('ensureBannerWillShowFor', () => {
        it('should force next transition to show banner for same slot', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Without ensureBannerWillShowFor, transitioning to slot 0 would be same-player
            tm.ensureBannerWillShowFor(0);

            const newGameState = createGameState({ currentPlayerSlot: 0 });
            await transitionAndSettle(tm, 0, newGameState);

            const state = get(tm.state);
            expect(state.showBanner).toBe(true);
        });

        it('should not change anything if slot does not match previous', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Slot 1 is not previousSlotIndex (which is 0), so no change
            tm.ensureBannerWillShowFor(1);

            // Transition to slot 1 is still a new turn (different from previous=0)
            const newGameState = createGameState({ currentPlayerSlot: 1 });
            await transitionAndSettle(tm, 1, newGameState);

            const state = get(tm.state);
            expect(state.showBanner).toBe(true);
        });
    });

    describe('getCurrentPlayerRegions', () => {
        it('should return regions owned by the current player', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 0, 2: 1, 3: 0 }
            });
            tm.initialize(gameState, players);

            const regions = tm.getCurrentPlayerRegions();
            expect(regions).toEqual([0, 1, 3]);
        });

        it('should return empty array when no game state', () => {
            const regions = tm.getCurrentPlayerRegions();
            expect(regions).toEqual([]);
        });

        it('should return empty array when player owns no regions', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 1, 1: 1 }
            });
            tm.initialize(gameState, players);

            const regions = tm.getCurrentPlayerRegions();
            expect(regions).toEqual([]);
        });

        it('should handle empty ownersByRegion', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: {}
            });
            tm.initialize(gameState, players);

            const regions = tm.getCurrentPlayerRegions();
            expect(regions).toEqual([]);
        });
    });

    describe('getMovableRegions', () => {
        it('should return owned regions with at least one soldier', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 0, 2: 0 },
                soldiersByRegion: {
                    0: [{ i: 1 }, { i: 2 }],
                    1: [],
                    2: [{ i: 3 }]
                }
            });
            tm.initialize(gameState, players);

            const regions = tm.getMovableRegions();
            expect(regions).toEqual([0, 2]);
        });

        it('should return empty array when no game state', () => {
            const regions = tm.getMovableRegions();
            expect(regions).toEqual([]);
        });

        it('should return empty array when all regions have no soldiers', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 0 },
                soldiersByRegion: { 0: [], 1: [] }
            });
            tm.initialize(gameState, players);

            const regions = tm.getMovableRegions();
            expect(regions).toEqual([]);
        });

        it('should handle missing soldiersByRegion entries', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 0 },
                soldiersByRegion: {}
            });
            tm.initialize(gameState, players);

            const regions = tm.getMovableRegions();
            expect(regions).toEqual([]);
        });
    });

    describe('isCurrentPlayerRegion', () => {
        it('should return true for regions owned by current player', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 1 }
            });
            tm.initialize(gameState, players);

            expect(tm.isCurrentPlayerRegion(0)).toBe(true);
        });

        it('should return false for regions owned by other player', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 1 }
            });
            tm.initialize(gameState, players);

            expect(tm.isCurrentPlayerRegion(1)).toBe(false);
        });

        it('should return false for unowned regions', () => {
            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0 }
            });
            tm.initialize(gameState, players);

            expect(tm.isCurrentPlayerRegion(5)).toBe(false);
        });

        it('should return false when no game state', () => {
            expect(tm.isCurrentPlayerRegion(0)).toBe(false);
        });
    });

    describe('getTurnStats', () => {
        it('should return correct statistics', () => {
            vi.setSystemTime(new Date(1000));

            const gameState = createGameState({
                currentPlayerSlot: 0,
                ownersByRegion: { 0: 0, 1: 0, 2: 1 },
                soldiersByRegion: {
                    0: [{ i: 1 }],
                    1: [],
                    2: [{ i: 2 }]
                }
            });
            tm.initialize(gameState, players);

            vi.setSystemTime(new Date(4000));

            const stats = tm.getTurnStats();
            expect(stats.currentPlayerIndex).toBe(0);
            expect(stats.turnDuration).toBe(3000);
            expect(stats.ownedRegions).toBe(2);
            expect(stats.movableRegions).toBe(1);
        });

        it('should return zeros when uninitialized', () => {
            const stats = tm.getTurnStats();
            expect(stats.currentPlayerIndex).toBe(0);
            expect(stats.ownedRegions).toBe(0);
            expect(stats.movableRegions).toBe(0);
        });
    });

    describe('reset', () => {
        it('should clear all state', () => {
            const gameState = createGameState({
                currentPlayerSlot: 1,
                ownersByRegion: { 0: 1 }
            });
            tm.initialize(gameState, players);

            tm.reset();

            const state = get(tm.state);
            expect(state.currentPlayerIndex).toBe(0);
            expect(state.previousPlayerIndex).toBeNull();
            expect(state.showBanner).toBe(false);
            expect(state.bannerComplete).toBe(true);
            expect(state.isTransitioning).toBe(false);

            expect(get(tm.gameData)).toBeNull();
            expect(get(tm.playerList)).toEqual([]);
        });

        it('should clear pending timers so they do not fire on stale state', () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Start a banner which schedules a timer
            tm.showInitialTurnBanner(0);

            tm.reset();

            // Advance time past the auto-complete - should not change reset state
            vi.advanceTimersByTime(5000);

            const state = get(tm.state);
            expect(state.showBanner).toBe(false);
        });
    });

    describe('showReplayBannerForPlayer', () => {
        it('should show replay banner for a player', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const promise = tm.showReplayBannerForPlayer(1);

            expect(get(tm.shouldShowReplayBanner)).toBe(true);
            expect(get(tm.replayPlayer)).toEqual(players[1]);

            // Auto-complete
            await vi.advanceTimersByTimeAsync(2200);
            await promise;

            expect(get(tm.shouldShowReplayBanner)).toBe(false);
        });

        it('should not show banner for same player twice in a row', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // First time - should show
            const promise1 = tm.showReplayBannerForPlayer(1);
            await vi.advanceTimersByTimeAsync(2200);
            await promise1;

            // Second time - should skip
            await tm.showReplayBannerForPlayer(1);
            expect(get(tm.shouldShowReplayBanner)).toBe(false);
        });

        it('should show banner for different player after first', async () => {
            const threePlayers = [createPlayer(0, 'Alice'), createPlayer(1, 'Bob'), createPlayer(2, 'Charlie')];
            const gameState = createGameState({
                currentPlayerSlot: 0,
                players: threePlayers
            });
            tm.initialize(gameState, threePlayers);

            // First player replay
            const promise1 = tm.showReplayBannerForPlayer(1);
            await vi.advanceTimersByTimeAsync(2200);
            await promise1;

            // Different player - should show
            const promise2 = tm.showReplayBannerForPlayer(2);
            expect(get(tm.shouldShowReplayBanner)).toBe(true);
            expect(get(tm.replayPlayer)).toEqual(threePlayers[2]);

            await vi.advanceTimersByTimeAsync(2200);
            await promise2;
        });

        it('should not show banner for unknown player', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            await tm.showReplayBannerForPlayer(99);
            expect(get(tm.shouldShowReplayBanner)).toBe(false);
        });
    });

    describe('onReplayBannerComplete', () => {
        it('should set replaying player slot and clear banner', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            const promise = tm.showReplayBannerForPlayer(1);

            // Manually complete
            tm.onReplayBannerComplete();
            await vi.advanceTimersByTimeAsync(0);
            await promise;

            expect(get(tm.replayPlayer)).toBeNull();
            expect(get(tm.replayingPlayerSlot)).toBe(1);
        });
    });

    describe('setReplayingPlayerSlot', () => {
        it('should set and clear the replaying player slot', () => {
            tm.setReplayingPlayerSlot(1);
            expect(get(tm.replayingPlayerSlot)).toBe(1);

            tm.setReplayingPlayerSlot(null);
            expect(get(tm.replayingPlayerSlot)).toBeNull();
        });
    });

    describe('clearReplayBannerTracking', () => {
        it('should reset all replay state', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Set up some replay state
            const promise = tm.showReplayBannerForPlayer(1);
            tm.onReplayBannerComplete();
            await vi.advanceTimersByTimeAsync(0);
            await promise;

            tm.clearReplayBannerTracking();

            expect(get(tm.replayPlayer)).toBeNull();
            expect(get(tm.replayingPlayerSlot)).toBeNull();

            // Should be able to show replay banner for same player again
            const promise2 = tm.showReplayBannerForPlayer(1);
            expect(get(tm.shouldShowReplayBanner)).toBe(true);

            await vi.advanceTimersByTimeAsync(2200);
            await promise2;
        });
    });

    describe('multi-player turn sequences', () => {
        it('should handle full turn cycle: A -> B -> A', async () => {
            const gameState = createGameState({ currentPlayerSlot: 0 });
            tm.initialize(gameState, players);

            // Turn transition to Bob (slot 1)
            const gs1 = createGameState({ currentPlayerSlot: 1 });
            await transitionAndSettle(tm, 1, gs1);

            expect(get(tm.state).currentPlayerIndex).toBe(1);
            expect(get(tm.state).showBanner).toBe(true);

            // Complete the banner
            tm.onBannerComplete();
            expect(get(tm.state).showBanner).toBe(false);

            // Turn transition back to Alice (slot 0)
            const gs2 = createGameState({ currentPlayerSlot: 0 });
            await transitionAndSettle(tm, 0, gs2);

            expect(get(tm.state).currentPlayerIndex).toBe(0);
            expect(get(tm.state).showBanner).toBe(true);
            expect(get(tm.state).previousPlayerIndex).toBe(1);
        });

        it('should handle 3-player game', async () => {
            const threePlayers = [createPlayer(0, 'Alice'), createPlayer(1, 'Bob'), createPlayer(2, 'Charlie')];
            const gameState = createGameState({ currentPlayerSlot: 0, players: threePlayers });
            tm.initialize(gameState, threePlayers);

            // Alice -> Bob
            await transitionAndSettle(tm, 1, createGameState({ currentPlayerSlot: 1, players: threePlayers }));
            tm.onBannerComplete();
            expect(get(tm.currentPlayer)).toEqual(threePlayers[1]);

            // Bob -> Charlie
            await transitionAndSettle(tm, 2, createGameState({ currentPlayerSlot: 2, players: threePlayers }));
            tm.onBannerComplete();
            expect(get(tm.currentPlayer)).toEqual(threePlayers[2]);

            // Charlie -> Alice
            await transitionAndSettle(tm, 0, createGameState({ currentPlayerSlot: 0, players: threePlayers }));
            expect(get(tm.currentPlayer)).toEqual(threePlayers[0]);
            expect(get(tm.previousPlayer)).toEqual(threePlayers[2]);
        });
    });
});
