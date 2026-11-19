import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import { AuctionManager } from '#lib/game/mechanics/AuctionManager.js';
import { AiAuctionStrategy } from '#lib/game/ai/AiAuctionStrategy.js';
import { createPlayerEvent, type PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { getPropertyName } from '#lib/game/mechanics/propertyUtils.js';
import { formatCredits } from '#lib/utils/formatUtils.js';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '#lib/utils/logMessageUtils.js';
import type { ApplyGalactopolyResult, GalactopolyActionPresentation } from '../types';

export function emptyPresentation(): GalactopolyActionPresentation {
    return {};
}

export function requirePlayer(gs: GalactopolyGameState, playerSlot: number): Player {
    const player = gs.getPlayerBySlot(playerSlot);
    if (!player) {
        throw new Error('Player not found');
    }
    return player;
}

export function requireCurrentTurn(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.currentPlayerSlot !== playerSlot) {
        throw new Error('Not your turn');
    }
}

export function requireNotEliminated(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.isPlayerEliminated(playerSlot)) {
        throw new Error('Player is already eliminated');
    }
}

export function syncNegativeCreditsTimer(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.getPlayerCredits(playerSlot) < 0) {
        gs.setNegativeCreditsTimer(playerSlot, Date.now());
    } else {
        gs.clearNegativeCreditsTimer(playerSlot);
    }
}

export function clearNegativeCreditsIfNonNegative(gs: GalactopolyGameState, playerSlot: number): void {
    if (gs.getPlayerCredits(playerSlot) >= 0) {
        gs.clearNegativeCreditsTimer(playerSlot);
    }
}

export function pushAiAuctionEvents(
    gs: GalactopolyGameState,
    playerEvents: PlayerEventPayload[]
): ReturnType<typeof AuctionManager.endAuction> | undefined {
    const aiResult = AiAuctionStrategy.processAiAuctionBids(gs);
    for (const event of aiResult.events) {
        playerEvents.push(
            createPlayerEvent(event.playerSlot, event.playerName, event.playerToken, event.type, event.message)
        );
    }
    if (AuctionManager.checkOnlyOnePlayerRemaining(gs)) {
        return endAuctionWithWinnerEvents(gs, playerEvents);
    }
    return undefined;
}

export function endAuctionWithWinnerEvents(
    gs: GalactopolyGameState,
    playerEvents: PlayerEventPayload[]
): ReturnType<typeof AuctionManager.endAuction> {
    const endResult = AuctionManager.endAuction(gs);
    if (!endResult.success) throw new Error(endResult.error || 'Failed to end auction');
    if (endResult.winnerSlot !== undefined) {
        playerEvents.push(
            createAuctionWinnerEvent(gs, endResult.winnerSlot, endResult.winningBid || 0, endResult.propertyId)
        );
    }
    return endResult;
}

export function calculateAdjustedPrice(gs: GalactopolyGameState, propertyId: number): number {
    const basePrice = PropertyManager.getPropertyPrice(propertyId);
    const multiplier = gs.state.settings?.planetsCostMultiple || 1;
    return Math.floor(basePrice * multiplier);
}

function setCompletionSuffix(setCompletion: { completed: boolean; setName?: string }): string {
    if (setCompletion.completed && setCompletion.setName) {
        return ` and completes the <strong>${setCompletion.setName}</strong> set!`;
    }
    return '';
}

export function createPurchaseEvents(
    player: Player,
    playerSlot: number,
    propertyName: string,
    price: number,
    setCompletion: { completed: boolean; setName?: string },
    propertyId?: number
): PlayerEventPayload[] {
    const message =
        `${formatPlayerNameForLog(player.name, playerSlot)} buys ${formatPropertyNameForLog(propertyName, propertyId)} for ${formatCredits(price)}` +
        setCompletionSuffix(setCompletion);
    const events = [createPlayerEvent(playerSlot, player.name, player.token, 'buy-property', message)];
    if (setCompletion.completed) {
        events.push(createPlayerEvent(playerSlot, player.name, player.token, 'complete-set', message));
    }
    return events;
}

function formatTradeSide(properties: number[], money: number): string {
    const props = properties.map(getPropertyName).join(', ') || 'nothing';
    return money > 0 ? `${props} and ${formatCredits(money)}` : props;
}

export function formatTradeMessage(
    initiatorName: string,
    initiatorSlot: number,
    recipientName: string,
    recipientSlot: number,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number
): string {
    const initiator = formatPlayerNameForLog(initiatorName, initiatorSlot);
    const recipient = formatPlayerNameForLog(recipientName, recipientSlot);
    return `${initiator} offers to trade ${formatTradeSide(initiatorProperties, initiatorMoney)} for ${recipient}'s ${formatTradeSide(recipientProperties, recipientMoney)}`;
}

export function createJailSentEvent(player: Player, playerSlot: number, reason: string): PlayerEventPayload {
    return createPlayerEvent(
        playerSlot,
        player.name,
        player.token,
        'jail-action',
        `${formatPlayerNameForLog(player.name, playerSlot)} was sent to Interstellar Prison${reason}`
    );
}

export function createAuctionWinnerEvent(
    gs: GalactopolyGameState,
    winnerSlot: number,
    winningBid: number,
    propertyId?: number
): PlayerEventPayload {
    const winner = requirePlayer(gs, winnerSlot);
    const propertyName = propertyId !== undefined ? getPropertyName(propertyId) : 'property';
    return createPlayerEvent(
        winnerSlot,
        winner.name,
        winner.token,
        'auction-end',
        `${formatPlayerNameForLog(winner.name, winnerSlot)} wins ${formatPropertyNameForLog(propertyName, propertyId)} at auction for <strong>${winningBid} credits</strong>`
    );
}

export function resultWithEvents(events: PlayerEventPayload[]): ApplyGalactopolyResult {
    return { presentation: { playerEvents: events.length > 0 ? events : undefined } };
}
