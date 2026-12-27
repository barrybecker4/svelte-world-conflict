import type { Player } from '#lib/game/entities/gameTypes.js';
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { TradeManager } from '#lib/game/mechanics/TradeManager.js';
import { getPropertyName } from '#lib/game/mechanics/propertyUtils.js';
import { createPlayerEvent, type PlayerEventPayload } from '#lib/game/utils/playerEventFactory.js';
import { formatPlayerNameForLog } from '#lib/utils/logMessageUtils.js';
import { formatCredits } from '#lib/utils/formatUtils.js';
import type { ApplyGalactopolyResult } from '../types';
import { emptyPresentation, formatTradeMessage, requireCurrentTurn, requirePlayer } from './helpers';

export function applyTradeOffer(
    gs: GalactopolyGameState,
    playerSlot: number,
    recipientSlot: number,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number,
    tradeId?: string
): ApplyGalactopolyResult {
    requireCurrentTurn(gs, playerSlot);
    const result = TradeManager.createTradeOffer(
        gs,
        playerSlot,
        recipientSlot,
        initiatorProperties,
        recipientProperties,
        initiatorMoney,
        recipientMoney,
        { tradeId }
    );
    if (!result.success || !result.tradeOffer) {
        throw new Error(result.error || 'Failed to create trade offer');
    }

    const initiator = requirePlayer(gs, playerSlot);
    const recipient = requirePlayer(gs, recipientSlot);
    const message = formatTradeMessage(
        initiator.name,
        playerSlot,
        recipient.name,
        recipientSlot,
        initiatorProperties,
        recipientProperties,
        initiatorMoney,
        recipientMoney
    );
    const playerEvents = [createPlayerEvent(playerSlot, initiator.name, initiator.token, 'trade-offer', message)];

    return {
        presentation: { playerEvents, tradeOffer: result.tradeOffer },
        extra: { tradeOffer: result.tradeOffer }
    };
}

function findTrade(gs: GalactopolyGameState, tradeId: string) {
    return gs.getPendingTrades().find(t => t.id === tradeId);
}

function tradeAcceptEvent(acceptingPlayer: Player, otherPlayer: Player, playerSlot: number): PlayerEventPayload {
    const message = `${formatPlayerNameForLog(acceptingPlayer.name, playerSlot)} accepts the trade with ${formatPlayerNameForLog(otherPlayer.name, otherPlayer.slotIndex)}`;
    return createPlayerEvent(playerSlot, acceptingPlayer.name, acceptingPlayer.token, 'trade-accept', message);
}

export function applyTradeAccept(
    gs: GalactopolyGameState,
    playerSlot: number,
    tradeId: string
): ApplyGalactopolyResult {
    const trade = findTrade(gs, tradeId);
    if (!trade) return { presentation: emptyPresentation() };

    const result = TradeManager.acceptTrade(gs, tradeId, playerSlot);
    if (!result.success) throw new Error(result.error || 'Failed to accept trade');

    const initiator = gs.getPlayerBySlot(trade.initiatorSlot);
    const recipient = gs.getPlayerBySlot(trade.recipientSlot);
    if (!initiator || !recipient) {
        return { presentation: emptyPresentation() };
    }

    const acceptingPlayer = playerSlot === trade.initiatorSlot ? initiator : recipient;
    const otherPlayer = playerSlot === trade.initiatorSlot ? recipient : initiator;
    return {
        presentation: { playerEvents: [tradeAcceptEvent(acceptingPlayer, otherPlayer, playerSlot)] }
    };
}

export function applyTradeReject(
    gs: GalactopolyGameState,
    playerSlot: number,
    tradeId: string
): ApplyGalactopolyResult {
    const trade = findTrade(gs, tradeId);
    if (!trade) return { presentation: emptyPresentation() };

    const result = TradeManager.rejectTrade(gs, tradeId, playerSlot);
    if (!result.success) throw new Error(result.error || 'Failed to reject trade');

    const rejectingPlayer = requirePlayer(gs, playerSlot);
    const otherPlayerSlot = trade.initiatorSlot === playerSlot ? trade.recipientSlot : trade.initiatorSlot;
    const otherPlayer = requirePlayer(gs, otherPlayerSlot);
    const message = `${formatPlayerNameForLog(rejectingPlayer.name, playerSlot)} rejects the trade offer from ${formatPlayerNameForLog(otherPlayer.name, otherPlayerSlot)}`;

    return {
        presentation: {
            playerEvents: [
                createPlayerEvent(playerSlot, rejectingPlayer.name, rejectingPlayer.token, 'trade-reject', message)
            ]
        }
    };
}

function formatNegotiateMessage(
    initiator: { name: string; slotIndex: number },
    recipient: { name: string; slotIndex: number },
    tradeOffer: NonNullable<ReturnType<typeof TradeManager.negotiateTrade>['tradeOffer']>
): string {
    const initiatorProps = tradeOffer.initiatorProperties.map(getPropertyName).join(', ') || 'nothing';
    const recipientProps = tradeOffer.recipientProperties.map(getPropertyName).join(', ') || 'nothing';
    const initiatorMoney = tradeOffer.initiatorMoney > 0 ? ` and ${formatCredits(tradeOffer.initiatorMoney)}` : '';
    const recipientMoney = tradeOffer.recipientMoney > 0 ? ` and ${formatCredits(tradeOffer.recipientMoney)}` : '';
    return `${formatPlayerNameForLog(initiator.name, initiator.slotIndex)} negotiates: ${initiatorProps}${initiatorMoney} for ${formatPlayerNameForLog(recipient.name, recipient.slotIndex)}'s ${recipientProps}${recipientMoney}`;
}

export function applyTradeNegotiate(
    gs: GalactopolyGameState,
    playerSlot: number,
    tradeId: string,
    newInitiatorProperties: number[],
    newRecipientProperties: number[],
    newInitiatorMoney: number,
    newRecipientMoney: number,
    newTradeId?: string
): ApplyGalactopolyResult {
    const result = TradeManager.negotiateTrade(
        gs,
        tradeId,
        playerSlot,
        newInitiatorProperties,
        newRecipientProperties,
        newInitiatorMoney,
        newRecipientMoney,
        { newTradeId }
    );
    if (!result.success) throw new Error(result.error || 'Failed to negotiate trade');

    const playerEvents: PlayerEventPayload[] = [];
    if (result.tradeOffer) {
        const initiator = gs.getPlayerBySlot(result.tradeOffer.initiatorSlot);
        const recipient = gs.getPlayerBySlot(result.tradeOffer.recipientSlot);
        if (initiator && recipient) {
            playerEvents.push(
                createPlayerEvent(
                    playerSlot,
                    initiator.name,
                    initiator.token,
                    'trade-negotiate',
                    formatNegotiateMessage(initiator, recipient, result.tradeOffer)
                )
            );
        }
    }

    return {
        presentation: {
            playerEvents: playerEvents.length > 0 ? playerEvents : undefined,
            tradeOffer: result.tradeOffer
        },
        extra: { tradeOffer: result.tradeOffer }
    };
}
