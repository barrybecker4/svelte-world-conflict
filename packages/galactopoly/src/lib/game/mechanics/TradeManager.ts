/**
 * Trade Manager
 * Handles trade offers, negotiations, and trade execution
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { TradeOffer } from '../entities/gameTypes';
import { TradeValidator } from './TradeValidator';

export class TradeManager {
    /**
     * Create a new trade offer
     */
    static createTradeOffer(
        state: GalactopolyGameState,
        initiatorSlot: number,
        recipientSlot: number,
        initiatorProperties: number[],
        recipientProperties: number[],
        initiatorMoney: number,
        recipientMoney: number,
        options?: { tradeId?: string }
    ): { success: boolean; error?: string; tradeOffer?: TradeOffer } {
        // Validate trade offer
        const validationError = TradeValidator.validateTradeOffer(
            state,
            initiatorSlot,
            recipientSlot,
            initiatorProperties,
            recipientProperties,
            initiatorMoney,
            recipientMoney
        );
        if (validationError) {
            return { success: false, error: validationError };
        }

        const authoritativeId = options?.tradeId;

        // Check if there's already a pending trade between these players
        const existingTrade = this.getTradeOffer(state, initiatorSlot, recipientSlot);
        if (existingTrade) {
            // Update existing trade; align id with server when replaying a wire action
            if (authoritativeId) {
                existingTrade.id = authoritativeId;
            }
            existingTrade.initiatorProperties = initiatorProperties;
            existingTrade.recipientProperties = recipientProperties;
            existingTrade.initiatorMoney = initiatorMoney;
            existingTrade.recipientMoney = recipientMoney;
            existingTrade.status = 'pending';
            existingTrade.lastUpdated = Date.now();

            return { success: true, tradeOffer: existingTrade };
        }

        // Create new trade offer (reuse authoritative id when reducing a wire action)
        const tradeOffer: TradeOffer = {
            id: authoritativeId ?? `trade-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            initiatorSlot,
            recipientSlot,
            initiatorProperties: [...initiatorProperties],
            recipientProperties: [...recipientProperties],
            initiatorMoney,
            recipientMoney,
            status: 'pending',
            createdAt: Date.now(),
            lastUpdated: Date.now()
        };

        // Add to pending trades
        if (!state.state.pendingTrades) {
            state.state.pendingTrades = [];
        }
        state.state.pendingTrades.push(tradeOffer);

        return { success: true, tradeOffer };
    }

    /**
     * Get a trade offer between two players
     */
    static getTradeOffer(
        state: GalactopolyGameState,
        initiatorSlot: number,
        recipientSlot: number
    ): TradeOffer | undefined {
        if (!state.state.pendingTrades) return undefined;

        return state.state.pendingTrades.find(
            trade =>
                (Number(trade.initiatorSlot) === Number(initiatorSlot) &&
                    Number(trade.recipientSlot) === Number(recipientSlot)) ||
                (Number(trade.initiatorSlot) === Number(recipientSlot) &&
                    Number(trade.recipientSlot) === Number(initiatorSlot))
        );
    }

    /**
     * Get all trade offers for a player (as initiator or recipient)
     */
    static getPlayerTrades(state: GalactopolyGameState, playerSlot: number): TradeOffer[] {
        if (!state.state.pendingTrades) return [];

        return state.state.pendingTrades.filter(
            trade =>
                Number(trade.initiatorSlot) === Number(playerSlot) ||
                Number(trade.recipientSlot) === Number(playerSlot)
        );
    }

    /**
     * Accept a trade offer
     */
    static acceptTrade(
        state: GalactopolyGameState,
        tradeId: string,
        acceptingPlayerSlot: number
    ): { success: boolean; error?: string } {
        if (!state.state.pendingTrades) {
            return { success: false, error: 'No pending trades' };
        }

        const tradeIndex = state.state.pendingTrades.findIndex(t => t.id === tradeId);
        if (tradeIndex === -1) {
            return { success: false, error: 'Trade offer not found' };
        }

        const trade = state.state.pendingTrades[tradeIndex];

        // Validate accepting player is either initiator or recipient
        if (
            Number(trade.initiatorSlot) !== Number(acceptingPlayerSlot) &&
            Number(trade.recipientSlot) !== Number(acceptingPlayerSlot)
        ) {
            return { success: false, error: 'You are not part of this trade' };
        }

        // Re-validate trade (properties might have been sold, mortgaged, etc. since offer was made)
        const validationError = TradeValidator.validateTradeForAcceptance(
            state,
            trade.initiatorSlot,
            trade.recipientSlot,
            trade.initiatorProperties,
            trade.recipientProperties,
            trade.initiatorMoney,
            trade.recipientMoney
        );
        if (validationError) {
            return { success: false, error: validationError };
        }

        // Execute the trade
        // Transfer properties
        for (const propId of trade.initiatorProperties) {
            state.removeProperty(trade.initiatorSlot, propId);
            state.addProperty(trade.recipientSlot, propId);
        }

        for (const propId of trade.recipientProperties) {
            state.removeProperty(trade.recipientSlot, propId);
            state.addProperty(trade.initiatorSlot, propId);
        }

        // Transfer money
        if (trade.initiatorMoney > 0) {
            state.subtractCredits(trade.initiatorSlot, trade.initiatorMoney);
            state.addCredits(trade.recipientSlot, trade.initiatorMoney);
        }

        if (trade.recipientMoney > 0) {
            state.subtractCredits(trade.recipientSlot, trade.recipientMoney);
            state.addCredits(trade.initiatorSlot, trade.recipientMoney);
        }

        // Remove trade from pending trades
        state.state.pendingTrades.splice(tradeIndex, 1);

        return { success: true };
    }

    /**
     * Reject a trade offer
     */
    static rejectTrade(
        state: GalactopolyGameState,
        tradeId: string,
        rejectingPlayerSlot: number
    ): { success: boolean; error?: string } {
        if (!state.state.pendingTrades) {
            return { success: false, error: 'No pending trades' };
        }

        const tradeIndex = state.state.pendingTrades.findIndex(t => t.id === tradeId);
        if (tradeIndex === -1) {
            return { success: false, error: 'Trade offer not found' };
        }

        const trade = state.state.pendingTrades[tradeIndex];

        // Validate rejecting player is either initiator or recipient
        if (
            Number(trade.initiatorSlot) !== Number(rejectingPlayerSlot) &&
            Number(trade.recipientSlot) !== Number(rejectingPlayerSlot)
        ) {
            return { success: false, error: 'You are not part of this trade' };
        }

        const signature = TradeManager.getTradeOfferSignature(
            trade.initiatorSlot,
            trade.recipientSlot,
            trade.initiatorProperties,
            trade.recipientProperties
        );
        if (!state.state.rejectedTradeOfferSignatures) {
            state.state.rejectedTradeOfferSignatures = [];
        }
        state.state.rejectedTradeOfferSignatures.push(signature);
        const maxRejected = 20;
        if (state.state.rejectedTradeOfferSignatures.length > maxRejected) {
            state.state.rejectedTradeOfferSignatures = state.state.rejectedTradeOfferSignatures.slice(-maxRejected);
        }

        // Remove trade from pending trades
        state.state.pendingTrades.splice(tradeIndex, 1);

        return { success: true };
    }

    /**
     * Create a deterministic signature for a trade offer so we can avoid re-proposing rejected offers.
     */
    static getTradeOfferSignature(
        initiatorSlot: number,
        recipientSlot: number,
        initiatorProperties: number[],
        recipientProperties: number[]
    ): string {
        const a = [...initiatorProperties].sort((x, y) => x - y).join(',');
        const b = [...recipientProperties].sort((x, y) => x - y).join(',');
        return `${initiatorSlot},${recipientSlot},${a},${b}`;
    }

    /**
     * Negotiate (counter-offer) a trade
     * This creates a new offer with swapped roles
     */
    static negotiateTrade(
        state: GalactopolyGameState,
        tradeId: string,
        negotiatingPlayerSlot: number,
        newInitiatorProperties: number[],
        newRecipientProperties: number[],
        newInitiatorMoney: number,
        newRecipientMoney: number,
        options?: { newTradeId?: string }
    ): { success: boolean; error?: string; tradeOffer?: TradeOffer } {
        if (!state.state.pendingTrades) {
            return { success: false, error: 'No pending trades' };
        }

        const tradeIndex = state.state.pendingTrades.findIndex(t => t.id === tradeId);
        if (tradeIndex === -1) {
            return { success: false, error: 'Trade offer not found' };
        }

        const trade = state.state.pendingTrades[tradeIndex];

        // Validate negotiating player is the recipient (only recipient can negotiate)
        if (Number(trade.recipientSlot) !== Number(negotiatingPlayerSlot)) {
            return { success: false, error: 'Only the recipient can negotiate a trade' };
        }

        // Remove old trade
        state.state.pendingTrades.splice(tradeIndex, 1);

        // Create new trade with swapped roles (old recipient becomes new initiator)
        return this.createTradeOffer(
            state,
            trade.recipientSlot, // New initiator (was recipient)
            trade.initiatorSlot, // New recipient (was initiator)
            newInitiatorProperties, // Properties from new initiator
            newRecipientProperties, // Properties from new recipient
            newInitiatorMoney, // Money from new initiator
            newRecipientMoney, // Money from new recipient
            { tradeId: options?.newTradeId }
        );
    }

    /**
     * Cancel a trade offer (only initiator can cancel)
     */
    static cancelTrade(
        state: GalactopolyGameState,
        tradeId: string,
        cancelingPlayerSlot: number
    ): { success: boolean; error?: string } {
        if (!state.state.pendingTrades) {
            return { success: false, error: 'No pending trades' };
        }

        const tradeIndex = state.state.pendingTrades.findIndex(t => t.id === tradeId);
        if (tradeIndex === -1) {
            return { success: false, error: 'Trade offer not found' };
        }

        const trade = state.state.pendingTrades[tradeIndex];

        // Only initiator can cancel
        if (Number(trade.initiatorSlot) !== Number(cancelingPlayerSlot)) {
            return { success: false, error: 'Only the initiator can cancel a trade' };
        }

        // Remove trade from pending trades
        state.state.pendingTrades.splice(tradeIndex, 1);

        return { success: true };
    }
}
