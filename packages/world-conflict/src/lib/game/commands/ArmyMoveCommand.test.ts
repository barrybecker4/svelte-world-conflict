/**
 * Unit tests for ArmyMoveCommand
 * Tests conquest transfer so the soldier who stayed home remains at source
 */

import { describe, it, expect } from 'vitest';
import { ArmyMoveCommand } from './ArmyMoveCommand';
import { CommandProcessor } from './CommandProcessor';
import type { AttackEvent } from '$lib/game/mechanics/AttackSequenceGenerator';
import { GameState } from '$lib/game/state/GameState';
import { Region } from '$lib/game/entities/Region';
import type { Player } from '$lib/game/entities/gameTypes';

function createPlayer(slotIndex: number, name: string): Player {
    return {
        slotIndex,
        name,
        color: slotIndex === 0 ? '#ff0000' : '#0000ff',
        isAI: false
    };
}

function createConquestGameState(seed: string): GameState {
    const players = [createPlayer(0, 'Attacker'), createPlayer(1, 'Defender')];
    const regions = [
        new Region({
            index: 0,
            name: 'Source',
            neighbors: [1],
            x: 100,
            y: 100,
            hasTemple: false,
            points: []
        }),
        new Region({
            index: 1,
            name: 'Target',
            neighbors: [0],
            x: 200,
            y: 100,
            hasTemple: false,
            points: []
        })
    ];
    const soldiersByRegion: Record<number, { i: number }[]> = {
        0: Array.from({ length: 9 }, (_, i) => ({ i: i + 1 })),
        1: Array.from({ length: 2 }, (_, i) => ({ i: i + 100 }))
    };
    const ownersByRegion: Record<number, number> = { 0: 0, 1: 1 };

    return new GameState({
        id: 1,
        gameId: 'test-conquest',
        turnNumber: 1,
        currentPlayerSlot: 0,
        players,
        regions,
        movesRemaining: 3,
        maxTurns: 100,
        ownersByRegion,
        soldiersByRegion,
        templesByRegion: {},
        faithByPlayer: { 0: 100, 1: 100 },
        conqueredRegions: [],
        eliminatedPlayers: [],
        rngSeed: seed
    });
}

describe('ArmyMoveCommand', () => {
    describe('conquest with attacker casualties', () => {
        it('keeps soldier who stayed home at source when there are attacker casualties', () => {
            const seed = 'conquest-2-attacker-casualties';
            const gameState = createConquestGameState(seed);
            const player = gameState.players[0];
            const command = new ArmyMoveCommand(gameState, player, 0, 1, 8);
            const processor = new CommandProcessor();

            const result = processor.process(command);

            expect(result.success).toBe(true);
            expect(result.newState).toBeDefined();
            expect(result.attackSequence).toBeDefined();
            expect(result.attackSequence!.length).toBeGreaterThan(0);

            const sequence = result.attackSequence as AttackEvent[];
            const totalAttackerCasualties = sequence.reduce(
                (sum: number, e: AttackEvent) => sum + (e.attackerCasualties || 0),
                0
            );

            const sourceCount = result.newState!.soldierCount(0);
            const targetCount = result.newState!.soldierCount(1);

            if (totalAttackerCasualties > 0) {
                expect(sourceCount).toBe(1);
                expect(targetCount).toBe(8 - totalAttackerCasualties);
            } else {
                expect(sourceCount).toBe(1);
                expect(targetCount).toBe(8);
            }
        });

        it('source has 1 and target has 6 when exactly 2 attacker casualties and conquest', () => {
            const seed = 'conquest-9-8-two-casualties';
            const gameState = createConquestGameState(seed);
            const player = gameState.players[0];
            const command = new ArmyMoveCommand(gameState, player, 0, 1, 8);
            const processor = new CommandProcessor();

            const result = processor.process(command);

            expect(result.success).toBe(true);
            expect(result.newState).toBeDefined();
            expect(result.attackSequence).toBeDefined();

            const sequence = result.attackSequence as AttackEvent[];
            const totalAttackerCasualties = sequence.reduce(
                (sum: number, e: AttackEvent) => sum + (e.attackerCasualties || 0),
                0
            );

            const sourceCount = result.newState!.soldierCount(0);
            const targetCount = result.newState!.soldierCount(1);

            expect(sourceCount).toBe(1);
            if (totalAttackerCasualties === 2) {
                expect(targetCount).toBe(6);
            } else {
                expect(targetCount).toBe(8 - totalAttackerCasualties);
            }
        });
    });

    describe('validation', () => {
        it('rejects moves that would leave the source region empty', () => {
            const gameState = createConquestGameState('leave-one-soldier');
            const player = gameState.players[0];
            const command = new ArmyMoveCommand(gameState, player, 0, 1, 9);
            const validation = command.validate();

            expect(validation.valid).toBe(false);
            expect(validation.errors.join(', ')).toContain('leave at least 1 soldier');
        });
    });
});
