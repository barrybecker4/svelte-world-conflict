import { describe, it, expect } from 'vitest';
import { addToLotteryPool, getLotteryLandingPayout, shouldResetLotteryPoolAfterPayout } from './lotteryPoolUtils';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

describe('lotteryPoolUtils', () => {
    const defaultSettings: GameSettings = {
        planetsCostMultiple: 1,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: true,
        hyperwarpPassingAmount: 200
    };

    function createState(settings: GameSettings = defaultSettings) {
        const slots: PlayerSlot[] = [{ slotIndex: 0, type: 'AI', defaultName: 'AI 1' }];
        return GalactopolyGameStateFactory.createInitialState('test-game', slots, settings, 'seed-1');
    }

    describe('addToLotteryPool', () => {
        it('adds to pool when lotteryIncludesFees is enabled', () => {
            const state = createState();
            addToLotteryPool(state, 75);
            expect(state.state.lotteryPool).toBe(75);
        });

        it('does not add to pool when lotteryIncludesFees is disabled', () => {
            const state = createState({ ...defaultSettings, lotteryIncludesFees: false });
            addToLotteryPool(state, 75);
            expect(state.state.lotteryPool).toBe(0);
        });

        it('ignores zero or negative amounts', () => {
            const state = createState();
            addToLotteryPool(state, 0);
            addToLotteryPool(state, -10);
            expect(state.state.lotteryPool).toBe(0);
        });
    });

    describe('getLotteryLandingPayout', () => {
        it('returns fixed payout plus pool when lotteryIncludesFees is enabled', () => {
            expect(getLotteryLandingPayout(defaultSettings, 75)).toBe(575);
        });

        it('returns fixed payout only when lotteryIncludesFees is disabled', () => {
            expect(getLotteryLandingPayout({ ...defaultSettings, lotteryIncludesFees: false }, 75)).toBe(500);
        });

        it('returns pool only when fixed payout is zero and fees are included', () => {
            expect(getLotteryLandingPayout({ ...defaultSettings, fixedLotteryPayout: 0 }, 300)).toBe(300);
        });
    });

    describe('shouldResetLotteryPoolAfterPayout', () => {
        it('returns true when lotteryIncludesFees is enabled', () => {
            expect(shouldResetLotteryPoolAfterPayout(defaultSettings)).toBe(true);
        });

        it('returns true when fixed payout is zero', () => {
            expect(
                shouldResetLotteryPoolAfterPayout({
                    ...defaultSettings,
                    lotteryIncludesFees: false,
                    fixedLotteryPayout: 0
                })
            ).toBe(true);
        });

        it('returns false when fees are excluded and fixed payout is set', () => {
            expect(shouldResetLotteryPoolAfterPayout({ ...defaultSettings, lotteryIncludesFees: false })).toBe(false);
        });
    });
});
