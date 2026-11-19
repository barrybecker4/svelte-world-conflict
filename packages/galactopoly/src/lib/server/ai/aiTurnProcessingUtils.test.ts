import { describe, expect, it } from 'vitest';
import {
    ANIMATION_CONSTANTS,
    calculateReplayDuration,
    calculateExpectedAnimationDuration
} from './aiTurnProcessingUtils';
import type { MovementReplay } from '#lib/game/entities/gameTypes.js';

describe('aiTurnProcessingUtils', () => {
    describe('ANIMATION_CONSTANTS', () => {
        it('defines expected keys', () => {
            expect(ANIMATION_CONSTANTS.DICE_ROLL_DURATION_MS).toBe(1000);
            expect(ANIMATION_CONSTANTS.STEP_DURATION_MS).toBe(300);
            expect(ANIMATION_CONSTANTS.DIAGONAL_DURATION_MS).toBe(1500);
            expect(ANIMATION_CONSTANTS.CLEANUP_DELAY_MS).toBe(500);
            expect(ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS).toBe(1500);
            expect(ANIMATION_CONSTANTS.ANIMATION_BUFFER_MS).toBe(500);
            expect(ANIMATION_CONSTANTS.INTER_AI_BUFFER_MS).toBe(800);
        });
    });

    describe('calculateReplayDuration', () => {
        it('includes dice roll when present', () => {
            const replay: MovementReplay = {
                id: 'replay-1',
                playerSlotIndex: 0,
                fromPosition: 0,
                toPosition: 5,
                spaces: 5,
                isDiagonal: false,
                diceRoll: { die1: 2, die2: 3, total: 5 },
                timestamp: Date.now()
            };
            const duration = calculateReplayDuration(replay);
            expect(duration).toBeGreaterThanOrEqual(1000 + 5 * 300 + 500);
        });

        it('uses step duration for non-diagonal movement', () => {
            const replay: MovementReplay = {
                id: 'replay-1',
                playerSlotIndex: 0,
                fromPosition: 0,
                toPosition: 3,
                spaces: 3,
                isDiagonal: false,
                diceRoll: undefined,
                timestamp: Date.now()
            };
            const duration = calculateReplayDuration(replay);
            expect(duration).toBe(3 * 300 + 500);
        });

        it('uses diagonal duration for diagonal movement', () => {
            const replay: MovementReplay = {
                id: 'replay-1',
                playerSlotIndex: 0,
                fromPosition: 30,
                toPosition: 0,
                spaces: 0,
                isDiagonal: true,
                diceRoll: undefined,
                timestamp: Date.now()
            };
            const duration = calculateReplayDuration(replay);
            expect(duration).toBe(1500 + 500);
        });
    });

    describe('calculateExpectedAnimationDuration', () => {
        it('returns minimum delay when no replays', () => {
            const duration = calculateExpectedAnimationDuration([]);
            expect(duration).toBe(ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS);
        });

        it('sums replay durations and adds buffer', () => {
            const replays: MovementReplay[] = [
                {
                    id: 'replay-1',
                    playerSlotIndex: 0,
                    fromPosition: 0,
                    toPosition: 2,
                    spaces: 2,
                    isDiagonal: false,
                    diceRoll: { die1: 1, die2: 1, total: 2 },
                    timestamp: Date.now()
                }
            ];
            const duration = calculateExpectedAnimationDuration(replays);
            const singleReplay = 1000 + 2 * 300 + 500;
            expect(duration).toBeGreaterThanOrEqual(singleReplay + ANIMATION_CONSTANTS.ANIMATION_BUFFER_MS);
            expect(duration).toBeGreaterThanOrEqual(ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS);
        });
    });
});
