import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { GalactopolyGameStateFactory } from '$lib/game/state/GalactopolyGameStateFactory';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import {
    checkAuctionExpired,
    shouldResumeAuctionAfterLocalExpiry
} from '$lib/composables/useAuctionTimer';
import type { GameSettings, PlayerSlot } from '$lib/game/entities/gameTypes';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('shouldResumeAuctionAfterLocalExpiry', () => {
    let gameState: ReturnType<typeof GalactopolyGameStateFactory.createInitialState>;

    beforeEach(() => {
        const settings: GameSettings = {
            planetsCostMultiple: 1,
            fixedLotteryPayout: 500,
            lotteryIncludesFees: true,
            hyperwarpPassingAmount: 200
        };
        const slots: PlayerSlot[] = [
            { slotIndex: 0, type: 'Set', defaultName: 'Player 1' },
            { slotIndex: 1, type: 'Set', defaultName: 'Player 2' }
        ];
        gameState = GalactopolyGameStateFactory.createInitialState('test-game', slots, settings, 'seed-1');
    });

    it('returns false when local expiry was not triggered', () => {
        AuctionManager.startAuction(gameState, 1, 0);
        const stateData = gameState.toJSON();

        expect(
            shouldResumeAuctionAfterLocalExpiry(stateData, false, false, true)
        ).toBe(false);
    });

    it('returns false when auction has actually expired even with bids', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
        AuctionManager.startAuction(gameState, 1, 0);
        gameState.addCredits(1, 5000);
        AuctionManager.placeBid(gameState, 1, 50);

        vi.spyOn(Date, 'now').mockReturnValue(1_050_000);
        const stateData = gameState.toJSON();

        expect(checkAuctionExpired(stateData)).toBe(true);
        expect(
            shouldResumeAuctionAfterLocalExpiry(stateData, true, true, true)
        ).toBe(false);
    });

    it('returns true when auction was extended by a bid after premature local expiry', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
        AuctionManager.startAuction(gameState, 1, 0);
        gameState.addCredits(1, 5000);
        AuctionManager.placeBid(gameState, 1, 50);

        const stateData = gameState.toJSON();

        expect(checkAuctionExpired(stateData)).toBe(false);
        expect(
            shouldResumeAuctionAfterLocalExpiry(stateData, true, true, true)
        ).toBe(true);
    });
});
