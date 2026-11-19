import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { AiAuctionStrategy } from '#lib/game/ai/AiAuctionStrategy.js';
import { GalactopolyGameStateFactory } from '#lib/game/state/GalactopolyGameStateFactory.js';
import { AuctionManager } from '#lib/game/mechanics/AuctionManager.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('AiAuctionStrategy', () => {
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

    describe('processAiAuctionBids', () => {
        it('returns state and empty events when no active auction', () => {
            gameState.state.activeAuction = undefined;
            const result = AiAuctionStrategy.processAiAuctionBids(gameState);
            expect(result.gameState).toBe(gameState);
            expect(result.events).toHaveLength(0);
        });

        it('processes AI bids when auction is active', () => {
            const startResult = AuctionManager.startAuction(gameState, 1, 0);
            expect(startResult.success).toBe(true);

            gameState.addCredits(0, 5000);
            const player = gameState.getPlayerBySlot(0);
            if (player) player.difficulty = 'medium';

            const result = AiAuctionStrategy.processAiAuctionBids(gameState);
            expect(result.gameState).toBe(gameState);
            expect(Array.isArray(result.events)).toBe(true);
        });

        it('skips current highest bidder', () => {
            const startResult = AuctionManager.startAuction(gameState, 1, 0);
            expect(startResult.success).toBe(true);
            gameState.state.activeAuction!.highestBidderSlot = 0;
            gameState.state.activeAuction!.currentBid = 100;
            gameState.addCredits(0, 5000);

            const result = AiAuctionStrategy.processAiAuctionBids(gameState);
            expect(result.events.filter((e: any) => e.type === 'auction-bid').length).toBe(0);
        });

        it('passes AI when cannot afford minimum bid', () => {
            const startResult = AuctionManager.startAuction(gameState, 1, 0);
            expect(startResult.success).toBe(true);
            gameState.subtractCredits(0, gameState.getPlayerCredits(0) - 5);

            const result = AiAuctionStrategy.processAiAuctionBids(gameState);
            expect(result.gameState.state.activeAuction?.passedPlayers).toContain(0);
        });
    });
});
