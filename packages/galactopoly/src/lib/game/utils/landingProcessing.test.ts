import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
    processTaxLanding,
    processLotteryLanding,
    processAutomaticLandingActions,
    getLotteryLandingPayout
} from './landingProcessing';
import { TaxManager } from '#lib/game/mechanics/TaxManager.js';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('landingProcessing', () => {
    let gameState: ReturnType<typeof GalactopolyGameStateFactory.createInitialState>;
    const defaultSettings: GameSettings = {
        planetsCostMultiple: 1,
        fixedLotteryPayout: 500,
        lotteryIncludesFees: true,
        hyperwarpPassingAmount: 200
    };

    beforeEach(() => {
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'AI', defaultName: 'AI 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Human' }
        ];
        gameState = GalactopolyGameStateFactory.createInitialState('test-game', slots, defaultSettings, 'seed-1');
    });

    describe('processTaxLanding', () => {
        it('returns null when type is not tax', () => {
            const result = processTaxLanding(gameState, 0, { type: 'lottery' });
            expect(result).toBeNull();
        });

        it('returns null when space is missing', () => {
            const result = processTaxLanding(gameState, 0, { type: 'tax' });
            expect(result).toBeNull();
        });

        it('returns playerEvent with Wealth Tax when payWealthTax succeeds', () => {
            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: true,
                amount: 100,
                breakdown: {
                    amount: 100,
                    credits: 1000,
                    tenPercent: 100,
                    capped: false
                }
            });
            const result = processTaxLanding(gameState, 0, {
                type: 'tax',
                space: { type: 'wealth-tax', position: 4 } as any
            });
            expect(result).not.toBeNull();
            expect(result!.playerEvent).toBeDefined();
            expect(result!.playerEvent!.eventType).toBe('pay-tax');
            expect(result!.playerEvent!.message).toContain('Wealth Tax');
            expect(result!.playerEvent!.message).toContain('(10% of $1,000)');
        });

        it('includes capped calculation in Wealth Tax event message', () => {
            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: true,
                amount: 200,
                breakdown: {
                    amount: 200,
                    credits: 3000,
                    tenPercent: 300,
                    capped: true
                }
            });
            const result = processTaxLanding(gameState, 0, {
                type: 'tax',
                space: { type: 'wealth-tax', position: 4 } as any
            });
            expect(result!.playerEvent!.message).toContain(
                '(capped at $200; 10% of $3,000 = $300)'
            );
        });

        it('returns playerEvent with Luxury Tax when payLuxuryTax succeeds', () => {
            vi.spyOn(TaxManager, 'payLuxuryTax').mockReturnValue({
                success: true,
                amount: 75
            });
            const result = processTaxLanding(gameState, 0, {
                type: 'tax',
                space: { type: 'luxury-tax', position: 38 } as any
            });
            expect(result).not.toBeNull();
            expect(result!.playerEvent!.eventType).toBe('pay-tax');
            expect(result!.playerEvent!.message).toContain('Luxury Tax');
        });

        it('returns null for unknown space type', () => {
            const result = processTaxLanding(gameState, 0, {
                type: 'tax',
                space: { type: 'property', position: 1 } as any
            });
            expect(result).toBeNull();
        });

        it('returns null when tax fails', () => {
            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: false,
                amount: 0,
                error: 'Insufficient funds'
            });
            const result = processTaxLanding(gameState, 0, {
                type: 'tax',
                space: { type: 'wealth-tax', position: 4 } as any
            });
            expect(result).toBeNull();
        });

        it('returns null when amount is zero', () => {
            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: true,
                amount: 0
            });
            const result = processTaxLanding(gameState, 0, {
                type: 'tax',
                space: { type: 'wealth-tax', position: 4 } as any
            });
            expect(result).toBeNull();
        });

        it('returns null when player does not exist', () => {
            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: true,
                amount: 100
            });
            const result = processTaxLanding(gameState, 99, {
                type: 'tax',
                space: { type: 'wealth-tax', position: 4 } as any
            });
            expect(result).toBeNull();
        });
    });

    describe('getLotteryLandingPayout', () => {
        it('returns fixedLotteryPayout plus pool when lotteryIncludesFees is true', () => {
            expect(getLotteryLandingPayout(defaultSettings, 300)).toBe(800);
        });

        it('returns fixedLotteryPayout only when lotteryIncludesFees is false', () => {
            expect(getLotteryLandingPayout({ ...defaultSettings, lotteryIncludesFees: false }, 300)).toBe(500);
        });

        it('returns lotteryPool when fixedLotteryPayout is zero and fees are included', () => {
            expect(getLotteryLandingPayout({ ...defaultSettings, fixedLotteryPayout: 0 }, 300)).toBe(300);
        });
    });

    describe('processLotteryLanding', () => {
        it('returns null when type is not lottery', () => {
            const result = processLotteryLanding(gameState, 0, { type: 'tax', space: { type: 'wealth-tax' } as any });
            expect(result).toBeNull();
        });

        it('adds credits and returns playerEvent when fixedLotteryPayout > 0', () => {
            const creditsBefore = gameState.getPlayerCredits(0);
            const result = processLotteryLanding(gameState, 0, { type: 'lottery' });
            expect(result).not.toBeNull();
            expect(result!.playerEvent!.eventType).toBe('lottery');
            expect(result!.playerEvent!.message).toContain('Lottery');
            expect(gameState.getPlayerCredits(0)).toBe(creditsBefore + 500);
            expect(gameState.state.lotteryPool).toBe(0);
        });

        it('resets lottery pool after payout when lotteryIncludesFees is true', () => {
            gameState.state.lotteryPool = 100;
            const creditsBefore = gameState.getPlayerCredits(0);
            processLotteryLanding(gameState, 0, { type: 'lottery' });
            expect(gameState.getPlayerCredits(0)).toBe(creditsBefore + 600);
            expect(gameState.state.lotteryPool).toBe(0);
        });

        it('uses lotteryPool when fixedLotteryPayout is 0 and resets pool', () => {
            gameState.state.settings.fixedLotteryPayout = 0;
            gameState.state.lotteryPool = 300;
            const creditsBefore = gameState.getPlayerCredits(0);
            const result = processLotteryLanding(gameState, 0, { type: 'lottery' });
            expect(result).not.toBeNull();
            expect(gameState.getPlayerCredits(0)).toBe(creditsBefore + 300);
            expect(gameState.state.lotteryPool).toBe(0);
        });

        it('returns null when payout is zero', () => {
            gameState.state.settings.fixedLotteryPayout = 0;
            gameState.state.lotteryPool = 0;
            const result = processLotteryLanding(gameState, 0, { type: 'lottery' });
            expect(result).toBeNull();
        });

        it('returns null when player does not exist', () => {
            const result = processLotteryLanding(gameState, 99, { type: 'lottery' });
            expect(result).toBeNull();
        });
    });

    describe('processAutomaticLandingActions', () => {
        it('returns null when landingAction is null', () => {
            expect(processAutomaticLandingActions(gameState, 0, null)).toBeNull();
        });

        it('delegates to processTaxLanding for type tax', () => {
            vi.spyOn(TaxManager, 'payWealthTax').mockReturnValue({
                success: true,
                amount: 50
            });
            const result = processAutomaticLandingActions(gameState, 0, {
                type: 'tax',
                space: { type: 'wealth-tax', position: 4 } as any
            });
            expect(result).not.toBeNull();
            expect(result!.playerEvent!.eventType).toBe('pay-tax');
        });

        it('delegates to processLotteryLanding for type lottery', () => {
            gameState.state.settings.fixedLotteryPayout = 500;
            const result = processAutomaticLandingActions(gameState, 0, { type: 'lottery' });
            expect(result).not.toBeNull();
            expect(result!.playerEvent!.eventType).toBe('lottery');
        });
    });
});
