/**
 * Unit tests for updateContext
 * Tests getUpdateContext and findIntermediateAiSlots used by GameStateUpdater
 */

import { describe, it, expect } from 'vitest';
import { getUpdateContext, findIntermediateAiSlots } from './updateContext';
import type { GameStateData, Player } from '$lib/game/entities/gameTypes';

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
    turnMoves?: GameStateData['turnMoves'];
    endResult?: GameStateData['endResult'];
    ownersByRegion?: Record<number, number>;
}): GameStateData {
    return {
        id: 1,
        gameId: 'test-game',
        turnNumber: options.turnNumber ?? 1,
        currentPlayerSlot: options.currentPlayerSlot ?? 0,
        players: options.players ?? [
            createPlayer(0, 'Human'),
            createPlayer(1, 'AI1', true),
            createPlayer(2, 'AI2', true)
        ],
        regions: [],
        movesRemaining: 3,
        maxTurns: 10,
        ownersByRegion: options.ownersByRegion ?? {},
        soldiersByRegion: {},
        templesByRegion: {},
        faithByPlayer: { 0: 0, 1: 0, 2: 0 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        rngSeed: 'test-seed',
        turnMoves: options.turnMoves,
        endResult: options.endResult
    };
}

describe('getUpdateContext', () => {
    const playerSlotIndex = 0;

    it('should detect new turn when currentState is null (e.g. reconnect)', () => {
        const cleanState = createGameState({ currentPlayerSlot: 1, turnNumber: 2 });
        const ctx = getUpdateContext(playerSlotIndex, null, cleanState, cleanState);
        expect(ctx.isNewTurn).toBe(true);
        expect(ctx.previousPlayerSlot).toBeUndefined();
        expect(ctx.isNowMyTurn).toBe(false);
    });

    it('should detect turn to local player', () => {
        const currentState = createGameState({ currentPlayerSlot: 1, turnNumber: 1 });
        const cleanState = createGameState({ currentPlayerSlot: 0, turnNumber: 2 });
        const ctx = getUpdateContext(playerSlotIndex, currentState, cleanState, cleanState);
        expect(ctx.isNewTurn).toBe(true);
        expect(ctx.previousPlayerSlot).toBe(1);
        expect(ctx.isNowMyTurn).toBe(true);
    });

    it('should detect turn to other player (not local)', () => {
        const currentState = createGameState({ currentPlayerSlot: 0, turnNumber: 1 });
        const cleanState = createGameState({ currentPlayerSlot: 1, turnNumber: 2 });
        const ctx = getUpdateContext(playerSlotIndex, currentState, cleanState, cleanState);
        expect(ctx.isNewTurn).toBe(true);
        expect(ctx.isNowMyTurn).toBe(false);
    });

    it('should set isOtherPlayerMove when previous turn was another player', () => {
        const currentState = createGameState({ currentPlayerSlot: 1, turnNumber: 1 });
        const cleanState = createGameState({ currentPlayerSlot: 2, turnNumber: 2 });
        const ctx = getUpdateContext(playerSlotIndex, currentState, cleanState, cleanState);
        expect(ctx.isOtherPlayerMove).toBe(true);
        expect(ctx.previousPlayerSlot).toBe(1);
    });

    it('should set willReplayTurn when previous was other player', () => {
        const currentState = createGameState({ currentPlayerSlot: 1, turnNumber: 1 });
        const cleanState = createGameState({ currentPlayerSlot: 2, turnNumber: 2, turnMoves: [{ type: 'army_move' }] });
        const ctx = getUpdateContext(playerSlotIndex, currentState, cleanState, cleanState);
        expect(ctx.willReplayTurn).toBe(true);
        expect(ctx.previousPlayerSlot).toBe(1);
    });

    it('should set replayAfterOurEndTurn when previous was local and new turn', () => {
        const currentState = createGameState({ currentPlayerSlot: 0, turnNumber: 1 });
        const cleanState = createGameState({ currentPlayerSlot: 1, turnNumber: 2 });
        const ctx = getUpdateContext(playerSlotIndex, currentState, cleanState, cleanState);
        expect(ctx.replayAfterOurEndTurn).toBe(true);
        expect(ctx.isNewTurn).toBe(true);
    });

    it('should compute newlyEliminatedThisTurn', () => {
        const players = [
            createPlayer(0, 'Human'),
            createPlayer(1, 'AI1', true),
            createPlayer(2, 'AI2', true)
        ];
        const currentState = createGameState({
            players,
            ownersByRegion: { 0: 0, 1: 1, 2: 2 }
        });
        const cleanState = createGameState({
            players,
            ownersByRegion: { 0: 0, 1: 0, 2: 2 }
        });
        const ctx = getUpdateContext(playerSlotIndex, currentState, cleanState, cleanState);
        expect(ctx.newlyEliminatedThisTurn).toContain(1);
    });
});

describe('findIntermediateAiSlots', () => {
    const playerSlotIndex = 0; // local human

    it('should return empty when old and new player are the same', () => {
        const oldState = createGameState({ currentPlayerSlot: 0 });
        const newState = createGameState({ currentPlayerSlot: 0, turnNumber: 2 });
        const slots = findIntermediateAiSlots(playerSlotIndex, oldState, newState);
        expect(slots).toEqual([]);
    });

    it('should return AI slots between old and new current player', () => {
        const players = [
            createPlayer(0, 'Human'),
            createPlayer(1, 'AI1', true),
            createPlayer(2, 'AI2', true)
        ];
        const ownersByRegion = { 0: 0, 1: 1, 2: 2 };
        const oldState = createGameState({ currentPlayerSlot: 0, players, ownersByRegion });
        const newState = createGameState({ currentPlayerSlot: 2, turnNumber: 2, players, ownersByRegion });
        const slots = findIntermediateAiSlots(playerSlotIndex, oldState, newState);
        expect(slots).toContain(1);
        expect(slots).not.toContain(0);
        expect(slots).not.toContain(2);
    });

    it('should exclude local player slot from result', () => {
        const oldState = createGameState({ currentPlayerSlot: 2 });
        const newState = createGameState({ currentPlayerSlot: 0, turnNumber: 2 });
        const slots = findIntermediateAiSlots(playerSlotIndex, oldState, newState);
        expect(slots).not.toContain(0);
    });

    it('should return empty when only one active player', () => {
        const singlePlayer = [createPlayer(0, 'Human')];
        const oldState = createGameState({ currentPlayerSlot: 0, players: singlePlayer });
        const newState = createGameState({ currentPlayerSlot: 0, turnNumber: 2, players: singlePlayer });
        const slots = findIntermediateAiSlots(playerSlotIndex, oldState, newState);
        expect(slots).toEqual([]);
    });

    it('should handle game ended (endResult set) and return AI slots for replay', () => {
        const players = [
            createPlayer(0, 'Human'),
            createPlayer(1, 'AI1', true),
            createPlayer(2, 'AI2', true)
        ];
        const oldState = createGameState({
            currentPlayerSlot: 0,
            players,
            turnNumber: 5,
            ownersByRegion: { 0: 0, 1: 1, 2: 2 }
        });
        const newState = createGameState({
            currentPlayerSlot: 0,
            players,
            turnNumber: 5,
            ownersByRegion: { 0: 0, 1: 1, 2: 2 },
            endResult: players[0]
        });
        const slots = findIntermediateAiSlots(playerSlotIndex, oldState, newState);
        expect(slots.length).toBeGreaterThan(0);
        expect(slots).not.toContain(0);
    });
});
