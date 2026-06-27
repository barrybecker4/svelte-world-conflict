import type { GalactopolyGameStateData, TradeOffer } from '$lib/game/entities/gameTypes';
import type { GalactopolyWireAction } from '$lib/game/actions/types';

function slotsEqual(a: number | undefined, b: number | undefined): boolean {
    if (a === undefined || b === undefined) return false;
    return Number(a) === Number(b);
}

export function findIncomingTrade(
    state: GalactopolyGameStateData | null,
    recipientSlot: number
): TradeOffer | undefined {
    return state?.pendingTrades?.find(
        t => t.status === 'pending' && slotsEqual(t.recipientSlot, recipientSlot)
    );
}

function findTradeBetweenPlayers(
    state: GalactopolyGameStateData | null,
    initiatorSlot: number,
    recipientSlot: number
): TradeOffer | undefined {
    return state?.pendingTrades?.find(
        t =>
            t.status === 'pending' &&
            slotsEqual(t.initiatorSlot, initiatorSlot) &&
            slotsEqual(t.recipientSlot, recipientSlot)
    );
}

function resolveTradeOfferActionTrade(
    state: GalactopolyGameStateData | null,
    action: Extract<GalactopolyWireAction, { type: 'tradeOffer' }>,
    recipientSlot: number
): TradeOffer | undefined {
    const fromPresentation = action.presentation?.tradeOffer;
    if (fromPresentation && slotsEqual(fromPresentation.recipientSlot, recipientSlot)) {
        return fromPresentation;
    }

    return (
        findTradeBetweenPlayers(state, action.playerSlot, action.recipientSlot) ??
        findIncomingTrade(state, recipientSlot)
    );
}

export interface TradeModalSyncCallbacks {
    openIncomingTrade: (trade: TradeOffer) => void;
    closeTradeModal: () => void;
}

/**
 * Open or close the incoming trade modal based on authoritative state and/or wire presentation.
 * Safe to call on duplicate/stale WS actions where state may not have been reduced yet.
 */
export function syncTradeModalFromAction(
    state: GalactopolyGameStateData | null,
    action: GalactopolyWireAction | undefined,
    playerSlotIndex: number,
    callbacks: TradeModalSyncCallbacks
): void {
    if (!action) return;

    const mySlot = Number(playerSlotIndex);

    if (action.type === 'tradeOffer') {
        if (!slotsEqual(action.recipientSlot, mySlot)) {
            const presentationTrade = action.presentation?.tradeOffer;
            if (!presentationTrade || !slotsEqual(presentationTrade.recipientSlot, mySlot)) {
                return;
            }
        }

        const trade = resolveTradeOfferActionTrade(state, action, mySlot);
        if (trade) {
            callbacks.openIncomingTrade(trade);
        }
        return;
    }

    if (action.type === 'tradeNegotiate') {
        const trade = action.presentation?.tradeOffer ?? findIncomingTrade(state, mySlot);
        if (trade && slotsEqual(trade.recipientSlot, mySlot)) {
            callbacks.openIncomingTrade(trade);
        }
        return;
    }

    if (action.type === 'tradeAccept' || action.type === 'tradeReject') {
        if (slotsEqual(action.playerSlot, mySlot)) {
            callbacks.closeTradeModal();
        }
    }
}

/** Open the modal when resyncing state that already contains a pending incoming trade. */
export function syncTradeModalFromState(
    state: GalactopolyGameStateData | null,
    playerSlotIndex: number,
    callbacks: Pick<TradeModalSyncCallbacks, 'openIncomingTrade'>
): void {
    const trade = findIncomingTrade(state, playerSlotIndex);
    if (trade) {
        callbacks.openIncomingTrade(trade);
    }
}
