/**
 * Unit tests for GameStateUpdater
 * Tests queue behavior, whenQueueDrained, destroy, and integration with mock TurnManager
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { writable, get } from 'svelte/store';
import { GameStateUpdater } from './GameStateUpdater';
import type { GameStateData, Player, Region } from '$lib/game/entities/gameTypes';
import type { ITurnManager, TurnState } from '$lib/game/mechanics/TurnManager';
import { MoveReplayer } from '$lib/client/feedback/MoveReplayer';

function createPlayer(slotIndex: number, name: string, isAI = false): Player {
    return {
        slotIndex,
        name,
        color: `#${String(slotIndex).repeat(6).slice(0, 6)}`,
        isAI
    };
}

function createGameState(options: {
    currentPlayerSlot?: number;
    turnNumber?: number;
    players?: Player[];
    ownersByRegion?: Record<number, number>;
}): GameStateData {
    return {
        id: 1,
        gameId: 'test-game',
        turnNumber: options.turnNumber ?? 1,
        currentPlayerSlot: options.currentPlayerSlot ?? 0,
        players: options.players ?? [createPlayer(0, 'Human'), createPlayer(1, 'AI', true)],
        regions: [],
        movesRemaining: 3,
        maxTurns: 10,
        ownersByRegion: options.ownersByRegion ?? {},
        soldiersByRegion: {},
        templesByRegion: {},
        faithByPlayer: { 0: 0, 1: 0 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        rngSeed: 'test-seed'
    };
}

function createMockTurnManager(): ITurnManager {
    const noop = vi.fn();
    const asyncNoop = vi.fn().mockResolvedValue(undefined);
    const stateStore = writable<TurnState>({
        currentPlayerIndex: 0,
        previousPlayerIndex: null,
        showBanner: false,
        bannerComplete: true,
        turnStartTime: 0,
        isTransitioning: false
    });
    const playerStore = writable<Player | null>(null);
    const gameDataStore = writable<GameStateData | null>(null);
    const boolStore = writable(false);
    const numberStore = writable<number | null>(null);
    return {
        initialize: noop,
        showInitialTurnBanner: asyncNoop,
        onBannerComplete: noop,
        onReplayBannerComplete: noop,
        updateGameState: noop,
        updatePlayerSlotTracking: noop,
        ensureBannerWillShowFor: noop,
        enableHighlighting: noop,
        hideBanner: noop,
        showReplayBannerForPlayer: asyncNoop,
        setReplayingPlayerSlot: noop,
        clearReplayBannerTracking: noop,
        reset: noop,
        transitionToPlayer: asyncNoop,
        state: { subscribe: stateStore.subscribe },
        currentPlayer: { subscribe: playerStore.subscribe },
        shouldShowBanner: { subscribe: boolStore.subscribe },
        shouldHighlightRegions: { subscribe: boolStore.subscribe },
        gameData: { subscribe: gameDataStore.subscribe },
        shouldShowReplayBanner: { subscribe: boolStore.subscribe },
        replayPlayer: { subscribe: playerStore.subscribe },
        replayingPlayerSlot: { subscribe: numberStore.subscribe }
    };
}

describe('GameStateUpdater', () => {
    let gameStateStore: ReturnType<typeof writable<GameStateData | null>>;
    let regionsStore: ReturnType<typeof writable<Region[]>>;
    let playersStore: ReturnType<typeof writable<Player[]>>;
    let eliminationBannersStore: ReturnType<typeof writable<number[]>>;
    let turnManager: ITurnManager;
    let moveReplayer: MoveReplayer;
    let showEliminationBanner: (playerSlotIndex: number) => void;
    let updater: GameStateUpdater;

    beforeEach(() => {
        gameStateStore = writable<GameStateData | null>(null);
        regionsStore = writable<Region[]>([]);
        playersStore = writable<Player[]>([]);
        eliminationBannersStore = writable<number[]>([]);
        turnManager = createMockTurnManager();
        moveReplayer = new MoveReplayer();
        showEliminationBanner = vi.fn();
        updater = new GameStateUpdater(
            gameStateStore,
            regionsStore,
            playersStore,
            eliminationBannersStore,
            0,
            () => null,
            moveReplayer,
            showEliminationBanner,
            turnManager
        );
    });

    describe('initializeWithState', () => {
        it('should set lastRawState so subsequent updates can be processed', () => {
            const initial = createGameState({ currentPlayerSlot: 0 });
            updater.initializeWithState(initial);
            updater.handleGameStateUpdate(createGameState({ currentPlayerSlot: 1, turnNumber: 2 }));
            return Promise.resolve().then(() => {
                const state = get(gameStateStore);
                expect(state).not.toBeNull();
                expect(state?.currentPlayerSlot).toBe(1);
            });
        });
    });

    describe('whenQueueDrained', () => {
        it('should resolve immediately when queue is empty and not processing', async () => {
            await expect(updater.whenQueueDrained()).resolves.toBeUndefined();
        });

        it('should resolve immediately when endTurnInProgress is true', async () => {
            updater.setEndTurnInProgress(true);
            await expect(updater.whenQueueDrained()).resolves.toBeUndefined();
        });

        it('should eventually resolve when queue drains after processing', async () => {
            const initial = createGameState({ currentPlayerSlot: 0 });
            updater.initializeWithState(initial);
            updater.handleGameStateUpdate(createGameState({ currentPlayerSlot: 0, turnNumber: 1 }));
            const drained = updater.whenQueueDrained();
            await expect(drained).resolves.toBeUndefined();
        });
    });

    describe('destroy', () => {
        it('should stop processing and clear queue', () => {
            updater.destroy();
            const state = createGameState({ currentPlayerSlot: 0 });
            updater.initializeWithState(state);
            updater.handleGameStateUpdate(createGameState({ currentPlayerSlot: 1, turnNumber: 2 }));
            const current = get(gameStateStore);
            expect(current).toBeNull();
        });

        it('should allow whenQueueDrained to resolve when queue had items and processing was deferred', async () => {
            vi.useFakeTimers();
            updater.initializeWithState(createGameState({ currentPlayerSlot: 0 }));
            updater.setIsBattleInProgressCallback(() => true);
            updater.handleGameStateUpdate(createGameState({ currentPlayerSlot: 1, turnNumber: 2 }));
            const drainedPromise = updater.whenQueueDrained();
            updater.destroy();
            await vi.advanceTimersByTimeAsync(150);
            await expect(drainedPromise).resolves.toBeUndefined();
            vi.useRealTimers();
        });
    });

    describe('handleGameStateUpdate', () => {
        it('should push normalized queue item and process when not destroyed', async () => {
            const initial = createGameState({ currentPlayerSlot: 0 });
            updater.initializeWithState(initial);
            const updated = createGameState({ currentPlayerSlot: 1, turnNumber: 2 });
            updater.handleGameStateUpdate(updated);
            await Promise.resolve();
            await Promise.resolve();
            const state = get(gameStateStore);
            expect(state?.currentPlayerSlot).toBe(1);
            expect(state?.turnNumber).toBe(2);
        });
    });

    describe('applyLocalUpdate', () => {
        it('should update stores and lastRawState immediately without queue', () => {
            const state = createGameState({ currentPlayerSlot: 0, turnNumber: 5 });
            updater.applyLocalUpdate(state);
            const stored = get(gameStateStore);
            expect(stored).not.toBeNull();
            expect(stored?.currentPlayerSlot).toBe(0);
            expect(stored?.turnNumber).toBe(5);
            expect(get(regionsStore)).toEqual(state.regions || []);
            expect(get(playersStore)).toEqual(state.players || []);
        });
    });

    describe('pushEndTurnResponseAndProcess', () => {
        it('should apply game end state immediately when no baseline', () => {
            const endState = createGameState({
                currentPlayerSlot: 0,
                turnNumber: 10,
                players: [createPlayer(0, 'Human'), createPlayer(1, 'AI', true)],
                ownersByRegion: { 0: 0 }
            });
            (endState as GameStateData & { endResult?: Player }).endResult = endState.players[0];
            updater.pushEndTurnResponseAndProcess(endState, null);
            const stored = get(gameStateStore);
            expect(stored?.endResult).toBeDefined();
            expect(stored?.turnNumber).toBe(10);
        });

        it('should unshift item with stateBefore when baseline provided', async () => {
            const initial = createGameState({ currentPlayerSlot: 0, turnNumber: 1 });
            updater.initializeWithState(initial);
            const stateBefore = createGameState({ currentPlayerSlot: 0, turnNumber: 1 });
            const newState = createGameState({ currentPlayerSlot: 1, turnNumber: 2 });
            updater.pushEndTurnResponseAndProcess(newState, stateBefore);
            await Promise.resolve();
            await Promise.resolve();
            const state = get(gameStateStore);
            expect(state?.turnNumber).toBe(2);
        });
    });

    describe('isCurrentlyReplayingMoves', () => {
        it('should return false initially', () => {
            expect(updater.isCurrentlyReplayingMoves()).toBe(false);
        });
    });

    describe('setEndTurnInProgress', () => {
        it('should cause whenQueueDrained to resolve immediately', async () => {
            updater.setEndTurnInProgress(true);
            await expect(updater.whenQueueDrained()).resolves.toBeUndefined();
        });
    });
});
