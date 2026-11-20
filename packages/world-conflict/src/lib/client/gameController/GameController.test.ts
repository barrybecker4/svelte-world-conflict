import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameController } from './GameController';
import { get } from 'svelte/store';
import type { GameStateData } from '#lib/game/entities/gameTypes.js';

describe('GameController - Move Queue Preservation', () => {
    let controller: GameController;
    let mockGameStore: any;
    let mockGameState: GameStateData;

    beforeEach(() => {
        mockGameState = {
            id: 12345,
            gameId: 'test-game-id',
            turnNumber: 2,
            currentPlayerSlot: 0,
            actionSeq: 10,
            players: [
                { slotIndex: 0, name: 'Player 1', isAI: false, faith: 100 },
                { slotIndex: 1, name: 'Player 2', isAI: false, faith: 100 }
            ],
            faithByPlayer: { 0: 100, 1: 100 },
            ownersByRegion: { 0: 0, 1: 1 },
            soldiersByRegion: { 0: [{ id: '1', slot: 0 }], 1: [{ id: '2', slot: 1 }] },
            templesByRegion: {},
            regions: [],
            movesRemaining: 3,
            conqueredRegions: [],
            numBoughtSoldiers: 0
        } as unknown as GameStateData;

        mockGameStore = {
            gameState: {
                subscribe: vi.fn((callback: any) => {
                    callback(mockGameState);
                    return vi.fn();
                }),
                set: vi.fn(),
                update: vi.fn()
            },
            initializeGame: vi.fn().mockResolvedValue({ gameState: mockGameState, moveSystem: null }),
            handleGameStateUpdate: vi.fn(),
            handleGameAction: vi.fn(),
            setEndTurnInProgress: vi.fn(),
            whenQueueDrained: vi.fn().mockResolvedValue(undefined),
            pushEndTurnResponseAndProcess: vi.fn(),
            hasPendingUpdates: vi.fn().mockReturnValue(false),
            getMoveSystem: vi.fn().mockReturnValue(null),
            setBattleAnimationSystem: vi.fn(),
            setIsBattleInProgressCallback: vi.fn(),
            setTriggerAiProcessingCallback: vi.fn(),
            setOnTurnReadyCallback: vi.fn(),
            showEliminationBanner: vi.fn(),
            regions: { subscribe: vi.fn(() => vi.fn()) },
            applyLocalUpdate: vi.fn(),
            applySnapshotCheckpoint: vi.fn(),
            enqueueSnapshotCheckpoint: vi.fn()
        };

        controller = new GameController('test-game-id', '0', mockGameStore);
    });

    it('should preserve move queue when turn number changes but still on local player turn', () => {
        const moveQueue = (controller as any).moveQueue;
        const syncClient = (controller as any).syncClient;

        syncClient.reset(mockGameState, mockGameState.actionSeq);

        moveQueue.push({ type: 'ARMY_MOVE', source: 0, destination: 1, count: 1 });
        expect(moveQueue.size()).toBe(1);

        const newState: GameStateData = {
            ...mockGameState,
            turnNumber: 3,
            currentPlayerSlot: 0,
            actionSeq: 11
        };

        syncClient.reset(newState, newState.actionSeq);

        expect(moveQueue.size()).toBe(1);
    });

    it('should clear move queue when turn changes to another player', () => {
        const moveQueue = (controller as any).moveQueue;
        const syncClient = (controller as any).syncClient;

        syncClient.reset(mockGameState, mockGameState.actionSeq);

        moveQueue.push({ type: 'ARMY_MOVE', source: 0, destination: 1, count: 1 });
        expect(moveQueue.size()).toBe(1);

        const newState: GameStateData = {
            ...mockGameState,
            turnNumber: 3,
            currentPlayerSlot: 1,
            actionSeq: 11
        };

        syncClient.reset(newState, newState.actionSeq);

        expect(moveQueue.size()).toBe(0);
    });

    it('should preserve move queue during end turn flow', () => {
        const moveQueue = (controller as any).moveQueue;

        moveQueue.push({ type: 'ARMY_MOVE', source: 0, destination: 1, count: 1 });
        moveQueue.push({ type: 'ARMY_MOVE', source: 1, destination: 2, count: 1 });
        expect(moveQueue.size()).toBe(2);

        const endTurnInProgressFlag = (controller as any).endTurnInProgressFlag;
        (controller as any).endTurnInProgressFlag = true;

        const syncClient = (controller as any).syncClient;
        const newState: GameStateData = {
            ...mockGameState,
            turnNumber: 3,
            currentPlayerSlot: 0,
            actionSeq: 11
        };

        syncClient.reset(newState, newState.actionSeq);

        expect(moveQueue.size()).toBe(2);

        (controller as any).endTurnInProgressFlag = endTurnInProgressFlag;
    });
});
