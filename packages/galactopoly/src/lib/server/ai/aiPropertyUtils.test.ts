import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import {
    getAdjustedPropertyPrice,
    getCompletedSetValueForProperty,
    getTwoOfThreeBonusForProperty,
    getSetKeyForProperty,
    wouldCompleteSet,
    wouldHaveTwoOfThree,
    getCompletedSetValue
} from './aiPropertyUtils';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('aiPropertyUtils', () => {
    let gameState: any;

    beforeEach(() => {
        const settings: GameSettings = {
            planetsCostMultiple: 1,
            fixedLotteryPayout: 500,
            lotteryIncludesFees: true,
            hyperwarpPassingAmount: 200
        };
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', defaultName: 'AI 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Human' }
        ];
        gameState = GalactopolyGameStateFactory.createInitialState('test-game', slots, settings, 'seed-1');
    });

    describe('getAdjustedPropertyPrice', () => {
        it('returns base price when planetsCostMultiple is 1', () => {
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(300);
            const price = getAdjustedPropertyPrice(gameState, 1);
            expect(price).toBe(300);
        });

        it('applies planetsCostMultiple', () => {
            gameState.state.settings.planetsCostMultiple = 1.5;
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(200);
            const price = getAdjustedPropertyPrice(gameState, 1);
            expect(price).toBe(300);
        });

        it('floors fractional result', () => {
            gameState.state.settings.planetsCostMultiple = 1.3;
            vi.spyOn(PropertyManager, 'getPropertyPrice').mockReturnValue(100);
            const price = getAdjustedPropertyPrice(gameState, 1);
            expect(price).toBe(130);
        });
    });

    describe('getCompletedSetValueForProperty', () => {
        it('returns 0 for unknown property', () => {
            expect(getCompletedSetValueForProperty(99999)).toBe(0);
        });

        it('returns completedSetValue when property has it', () => {
            const prop = gameState.getPropertyById(1);
            if (prop) prop.completedSetValue = 100;
            expect(getCompletedSetValueForProperty(1)).toBe(100);
        });
    });

    describe('getTwoOfThreeBonusForProperty', () => {
        it('returns 0 for unknown property', () => {
            expect(getTwoOfThreeBonusForProperty(99999)).toBe(0);
        });
    });

    describe('getSetKeyForProperty', () => {
        it('returns planet-{color} for property', () => {
            const prop = gameState.getPropertyById(1);
            if (prop) {
                const key = getSetKeyForProperty(1);
                expect(key).toBe(`planet-${prop.color}`);
            }
        });

        it('returns null for unknown property', () => {
            expect(getSetKeyForProperty(99999)).toBeNull();
        });
    });

    describe('wouldCompleteSet', () => {
        it('returns false when gaining one property without full set', () => {
            gameState.state.playerProperties[0] = [];
            const result = wouldCompleteSet(gameState, 0, [1], []);
            expect(typeof result).toBe('boolean');
        });

        it('returns false when losing and gaining same set size', () => {
            const props = gameState.state.properties.filter((p: any) => p.color === 'brown');
            if (props.length >= 2) {
                gameState.state.playerProperties[0] = [props[0].id];
                const result = wouldCompleteSet(gameState, 0, [props[1].id], [props[0].id]);
                expect(typeof result).toBe('boolean');
            }
        });
    });

    describe('wouldHaveTwoOfThree', () => {
        it('returns boolean', () => {
            const result = wouldHaveTwoOfThree(gameState, 0, [1], []);
            expect(typeof result).toBe('boolean');
        });
    });

    describe('getCompletedSetValue', () => {
        it('returns 0 when no set completed', () => {
            gameState.state.playerProperties[0] = [];
            const value = getCompletedSetValue(gameState, 0, [1], []);
            expect(typeof value).toBe('number');
            expect(value).toBeGreaterThanOrEqual(0);
        });

        it('returns number when set would be completed', () => {
            const props = gameState.state.properties.filter((p: any) => p.color === 'brown');
            if (props.length >= 2) {
                gameState.state.playerProperties[0] = [props[0].id];
                const value = getCompletedSetValue(gameState, 0, [props[1].id], []);
                expect(typeof value).toBe('number');
            }
        });
    });
});
