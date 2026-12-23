import { describe, it, expect, vi } from 'vitest';
import { Region } from '#lib/game/entities/Region.js';
import type { GameStateData, Player } from '#lib/game/entities/gameTypes.js';
import { MoveSystem } from './MoveSystem';
import { IDLE, SELECT_TARGET } from './moveConstants';

function createRegion(index: number, neighbors: number[]): Region {
    return new Region({
        index,
        name: `Region ${index}`,
        neighbors,
        x: 100 + index * 50,
        y: 100,
        hasTemple: false,
        points: []
    });
}

function createPlayer(slotIndex: number): Player {
    return {
        slotIndex,
        name: `Player ${slotIndex}`,
        color: '#9d9',
        isAI: false
    };
}

/**
 * Layout: 0 neighbors [1]; 1 neighbors [0,2]; 2 neighbors [1]; 3 isolated from 0.
 * Player 0 owns 0 and 3 (both with soldiers). Player 1 owns 1 and 2.
 */
function createGameState(): GameStateData {
    return {
        id: 1,
        gameId: 'test-game',
        turnNumber: 2,
        currentPlayerSlot: 0,
        players: [createPlayer(0), createPlayer(1)],
        regions: [createRegion(0, [1]), createRegion(1, [0, 2]), createRegion(2, [1]), createRegion(3, [])],
        movesRemaining: 3,
        maxTurns: 10,
        ownersByRegion: { 0: 0, 1: 1, 2: 1, 3: 0 },
        soldiersByRegion: {
            0: [{ i: 1 }, { i: 2 }],
            1: [{ i: 3 }],
            2: [{ i: 4 }],
            3: [{ i: 5 }, { i: 6 }]
        },
        templesByRegion: {},
        faithByPlayer: { 0: 0, 1: 0 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        rngSeed: 'test'
    };
}

describe('MoveSystem target highlighting', () => {
    it('highlights only adjacent neighbors after selecting a source', () => {
        const moveSystem = new MoveSystem(createGameState());
        moveSystem.handleRegionClick(0);

        expect(moveSystem.getState().mode).toBe(SELECT_TARGET);
        expect(moveSystem.getState().sourceRegion).toBe(0);
        expect(moveSystem.getValidTargetRegions()).toEqual([1]);
    });

    it('does not mark every region as a target after clicking a non-adjacent enemy region', () => {
        const onStateChange = vi.fn();
        const moveSystem = new MoveSystem(createGameState(), undefined, onStateChange);
        moveSystem.handleRegionClick(0);
        const afterSource = moveSystem.getValidTargetRegions();
        expect(afterSource).toEqual([1]);

        moveSystem.handleRegionClick(2); // owned by enemy, not adjacent to 0

        expect(moveSystem.getState().mode).toBe(IDLE);
        expect(moveSystem.getState().sourceRegion).toBeNull();
        expect(moveSystem.getValidTargetRegions()).toEqual([]);
        expect(moveSystem.getValidTargetRegions()).not.toEqual([0, 1, 2, 3]);
    });

    it('switches source when clicking a non-adjacent owned region with soldiers', () => {
        const moveSystem = new MoveSystem(createGameState());
        moveSystem.handleRegionClick(0);
        expect(moveSystem.getValidTargetRegions()).toEqual([1]);

        moveSystem.handleRegionClick(3); // owned by player 0, not adjacent

        expect(moveSystem.getState().mode).toBe(SELECT_TARGET);
        expect(moveSystem.getState().sourceRegion).toBe(3);
        expect(moveSystem.getValidTargetRegions()).toEqual([]);
    });

    it('still allows selecting an adjacent owned region as a move target', () => {
        const gameState = createGameState();
        gameState.ownersByRegion[1] = 0; // make neighbor owned
        gameState.soldiersByRegion[1] = [{ i: 10 }];
        const moveSystem = new MoveSystem(gameState);

        moveSystem.handleRegionClick(0);
        moveSystem.handleRegionClick(1);

        expect(moveSystem.getState().mode).not.toBe(SELECT_TARGET);
        expect(moveSystem.getState().sourceRegion).toBe(0);
        expect(moveSystem.getState().targetRegion).toBe(1);
    });
});
