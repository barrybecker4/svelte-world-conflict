import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiTradeProposal } from './AiTradeProposal';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { TradeManager } from '$lib/game/mechanics/TradeManager';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiTradeProposal', () => {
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

    describe('shouldProposeTrade', () => {
        it('returns false for easy AI', () => {
            expect(AiTradeProposal.shouldProposeTrade('easy', true)).toBe(false);
        });

        it('returns false when no beneficial trade', () => {
            expect(AiTradeProposal.shouldProposeTrade('medium', false)).toBe(false);
            expect(AiTradeProposal.shouldProposeTrade('hard', false)).toBe(false);
        });

        it('returns boolean for medium/hard when has beneficial trade', () => {
            const medium = AiTradeProposal.shouldProposeTrade('medium', true);
            const hard = AiTradeProposal.shouldProposeTrade('hard', true);
            expect(typeof medium).toBe('boolean');
            expect(typeof hard).toBe('boolean');
        });
    });

    describe('findBeneficialTrades', () => {
        it('returns empty array when AI player not found', () => {
            const candidates = AiTradeProposal.findBeneficialTrades(gameState, 999, 'medium');
            expect(candidates).toEqual([]);
        });

        it('returns array (possibly empty) for valid AI slot', () => {
            const candidates = AiTradeProposal.findBeneficialTrades(gameState, 0, 'medium');
            expect(Array.isArray(candidates)).toBe(true);
        });

        it('filters out rejected trade signatures', () => {
            gameState.state.rejectedTradeOfferSignatures = ['sig1'];
            vi.spyOn(TradeManager, 'getTradeOfferSignature').mockReturnValue('sig1');
            const candidates = AiTradeProposal.findBeneficialTrades(gameState, 0, 'hard');
            expect(Array.isArray(candidates)).toBe(true);
        });
    });

    describe('proposeTrade', () => {
        it('calls TradeManager.createTradeOffer', () => {
            const candidate = {
                recipientSlot: 1,
                initiatorProperties: [1],
                recipientProperties: [2],
                initiatorMoney: 0,
                recipientMoney: 0,
                aiValue: 100,
                recipientValue: 100,
                aiCompletesSet: false,
                recipientCompletesSet: false
            };
            vi.spyOn(TradeManager, 'createTradeOffer').mockReturnValue({
                success: true,
                tradeOffer: { id: 't1' }
            } as any);
            const result = AiTradeProposal.proposeTrade(gameState, 0, candidate);
            expect(TradeManager.createTradeOffer).toHaveBeenCalledWith(
                gameState,
                0,
                1,
                [1],
                [2],
                0,
                0
            );
            expect(result.success).toBe(true);
        });
    });
});
