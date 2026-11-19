import { describe, it, expect } from 'vitest';
import {
    createMovementReplay,
    createGoToPrisonReplays,
    addReplayToState,
    type DiceRoll
} from '#lib/game/utils/movementReplayUtils.js';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';

describe('movementReplayUtils', () => {
    describe('createMovementReplay', () => {
        it('creates replay with correct fields and id prefix when no diceRoll', () => {
            const replay = createMovementReplay('game-1', 0, 5, 10, 5, false);
            expect(replay.id).toMatch(/^movement-game-1-\d+-0$/);
            expect(replay.playerSlotIndex).toBe(0);
            expect(replay.fromPosition).toBe(5);
            expect(replay.toPosition).toBe(10);
            expect(replay.spaces).toBe(5);
            expect(replay.isDiagonal).toBe(false);
            expect(replay.timestamp).toBeGreaterThan(0);
            expect(replay.diceRoll).toBeUndefined();
        });

        it('includes diceRoll when provided', () => {
            const diceRoll: DiceRoll = { die1: 3, die2: 4, total: 7, isDoubles: false };
            const replay = createMovementReplay('game-2', 1, 0, 7, 7, false, diceRoll);
            expect(replay.diceRoll).toEqual({ die1: 3, die2: 4, total: 7 });
            expect(replay.playerSlotIndex).toBe(1);
        });
    });

    describe('createGoToPrisonReplays', () => {
        it('returns two replays: stepwise then diagonal', () => {
            const diceRoll: DiceRoll = { die1: 2, die2: 3, total: 5, isDoubles: false };
            const replays = createGoToPrisonReplays('game-1', 0, 10, 20, diceRoll);
            expect(replays).toHaveLength(2);

            const [stepwise, diagonal] = replays;
            expect(stepwise.fromPosition).toBe(10);
            expect(stepwise.toPosition).toBe(20);
            expect(stepwise.spaces).toBe(5);
            expect(stepwise.isDiagonal).toBe(false);
            expect(stepwise.diceRoll).toEqual({ die1: 2, die2: 3, total: 5 });
            expect(stepwise.id).toContain('stepwise');

            expect(diagonal.fromPosition).toBe(20);
            expect(diagonal.toPosition).toBe(0);
            expect(diagonal.spaces).toBe(0);
            expect(diagonal.isDiagonal).toBe(true);
            expect(diagonal.diceRoll).toBeUndefined();
            expect(diagonal.id).toContain('diagonal');

            expect(stepwise.timestamp).toBeLessThanOrEqual(diagonal.timestamp);
        });
    });

    describe('addReplayToState', () => {
        it('initializes recentMovementReplays when missing', () => {
            const gameState = { state: {} as any };
            const replay: MovementReplay = {
                id: 'r1',
                playerSlotIndex: 0,
                fromPosition: 0,
                toPosition: 1,
                spaces: 1,
                isDiagonal: false,
                timestamp: 1
            };
            addReplayToState(gameState, [replay]);
            expect(gameState.state.recentMovementReplays).toEqual([replay]);
        });

        it('appends one or more replays', () => {
            const gameState = { state: { recentMovementReplays: [] } as any };
            const r1: MovementReplay = {
                id: 'r1',
                playerSlotIndex: 0,
                fromPosition: 0,
                toPosition: 1,
                spaces: 1,
                isDiagonal: false,
                timestamp: 1
            };
            const r2: MovementReplay = {
                id: 'r2',
                playerSlotIndex: 0,
                fromPosition: 1,
                toPosition: 2,
                spaces: 1,
                isDiagonal: false,
                timestamp: 2
            };
            addReplayToState(gameState, [r1]);
            expect(gameState.state.recentMovementReplays).toHaveLength(1);
            addReplayToState(gameState, [r2]);
            expect(gameState.state.recentMovementReplays).toEqual([r1, r2]);
        });

        it('trims to 10 items when adding multiple replays exceeds limit', () => {
            const gameState = { state: { recentMovementReplays: [] as MovementReplay[] } as any };
            const makeReplay = (i: number): MovementReplay => ({
                id: `r${i}`,
                playerSlotIndex: 0,
                fromPosition: i,
                toPosition: i + 1,
                spaces: 1,
                isDiagonal: false,
                timestamp: i
            });
            for (let i = 0; i < 8; i++) {
                gameState.state.recentMovementReplays.push(makeReplay(i));
            }
            const fiveNew = [makeReplay(8), makeReplay(9), makeReplay(10), makeReplay(11), makeReplay(12)];
            addReplayToState(gameState, fiveNew);
            expect(gameState.state.recentMovementReplays).toHaveLength(10);
            expect(gameState.state.recentMovementReplays.map(r => r.id)).toEqual([
                'r3',
                'r4',
                'r5',
                'r6',
                'r7',
                'r8',
                'r9',
                'r10',
                'r11',
                'r12'
            ]);
        });
    });
});
