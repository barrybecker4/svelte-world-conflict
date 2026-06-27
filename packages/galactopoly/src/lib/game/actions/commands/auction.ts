import type {GalactopolyGameState} from '$lib/game/state/GalactopolyGameState';
import {AuctionManager} from '$lib/game/mechanics/AuctionManager';
import {getPropertyName} from '$lib/game/mechanics/propertyUtils';
import {createPlayerEvent, type PlayerEventPayload} from '$lib/game/utils/playerEventFactory';
import {formatPlayerNameForLog, formatPropertyNameForLog} from '$lib/utils/logMessageUtils';
import type {ApplyGalactopolyResult} from '../types';
import {
    createAuctionWinnerEvent,
    emptyPresentation,
    pushAiAuctionEvents,
    requirePlayer
} from './helpers';

function requireActiveAuction(gs: GalactopolyGameState): void {
    if (!gs.state.activeAuction) throw new Error('No active auction');
}

function auctionBidEvent(
    player: ReturnType<typeof requirePlayer>,
    playerSlot: number,
    amount: number,
    propertyId: number
): PlayerEventPayload {
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'auction-bid',
        `${formatPlayerNameForLog(player.name, playerSlot)} bids <strong>${amount} credits</strong> on ${formatPropertyNameForLog(getPropertyName(propertyId), propertyId)}`
    );
}

export function applyAuctionBid(
    gs: GalactopolyGameState,
    playerSlot: number,
    amount: number
): ApplyGalactopolyResult {
    requireActiveAuction(gs);
    const bidResult = AuctionManager.placeBid(gs, playerSlot, amount);
    if (!bidResult.success) throw new Error(bidResult.error || 'Failed to place bid');

    const auction = gs.state.activeAuction!;
    const playerEvents = [auctionBidEvent(requirePlayer(gs, playerSlot), playerSlot, amount, auction.propertyId)];
    pushAiAuctionEvents(gs, playerEvents);

    return { presentation: { playerEvents }, extra: { auction: gs.state.activeAuction } };
}

function shouldEndAuction(gs: GalactopolyGameState): boolean {
    return AuctionManager.checkOnlyOnePlayerRemaining(gs) || AuctionManager.checkAuctionExpired(gs);
}

function endAuctionWithWinnerEvents(gs: GalactopolyGameState, playerEvents: PlayerEventPayload[]) {
    const endResult = AuctionManager.endAuction(gs);
    if (!endResult.success) throw new Error(endResult.error || 'Failed to end auction');
    if (endResult.winnerSlot !== undefined) {
        playerEvents.push(createAuctionWinnerEvent(gs, endResult.winnerSlot, endResult.winningBid || 0));
    }
    return endResult;
}

function auctionEndedExtra(endResult: ReturnType<typeof AuctionManager.endAuction>) {
    return { auctionEnded: true, winner: endResult.winnerSlot, winningBid: endResult.winningBid };
}

export function applyAuctionPass(gs: GalactopolyGameState, playerSlot: number): ApplyGalactopolyResult {
    requireActiveAuction(gs);
    const passResult = AuctionManager.passOnAuction(gs, playerSlot);
    if (!passResult.success) throw new Error(passResult.error || 'Failed to pass on auction');

    const player = requirePlayer(gs, playerSlot);
    const playerEvents: PlayerEventPayload[] = [
        createPlayerEvent(
            playerSlot,
            player.name,
            player.token,
            'auction-pass',
            `${formatPlayerNameForLog(player.name, playerSlot)} passes on the auction`
        )
    ];

    if (!shouldEndAuction(gs)) return { presentation: { playerEvents } };
    const endResult = endAuctionWithWinnerEvents(gs, playerEvents);
    return { presentation: { playerEvents }, extra: auctionEndedExtra(endResult) };
}

export function applyAuctionEnd(gs: GalactopolyGameState): ApplyGalactopolyResult {
    if (!gs.state.activeAuction) return { presentation: emptyPresentation() };
    if (!AuctionManager.checkAuctionExpired(gs)) throw new Error('Auction has not expired yet');

    const playerEvents: PlayerEventPayload[] = [];
    const endResult = endAuctionWithWinnerEvents(gs, playerEvents);
    return {
        presentation: { playerEvents: playerEvents.length > 0 ? playerEvents : undefined },
        extra: auctionEndedExtra(endResult)
    };
}
