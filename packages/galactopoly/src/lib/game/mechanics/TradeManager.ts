/**
 * Trade Manager
 * Handles trade offers, negotiations, and trade execution
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { TradeOffer } from '../entities/gameTypes';
import { PropertyManager } from './PropertyManager';
import { getPropertyByAnyType } from './propertyUtils';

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
        recipientMoney: number
    ): { success: boolean; error?: string; tradeOffer?: TradeOffer } {
        // Validate players exist and are not eliminated
        const initiator = state.getPlayerBySlot(initiatorSlot);
        const recipient = state.getPlayerBySlot(recipientSlot);
        
        if (!initiator || !recipient) {
            return { success: false, error: 'Invalid player' };
        }
        
        if (state.isPlayerEliminated(initiatorSlot) || state.isPlayerEliminated(recipientSlot)) {
            return { success: false, error: 'Cannot trade with eliminated player' };
        }
        
        if (initiatorSlot === recipientSlot) {
            return { success: false, error: 'Cannot trade with yourself' };
        }
        
        // Validate initiator owns all properties they're offering
        const initiatorOwnedProps = state.getPlayerProperties(initiatorSlot);
        for (const propId of initiatorProperties) {
            if (!initiatorOwnedProps.includes(propId)) {
                return { success: false, error: 'You do not own all properties you are offering' };
            }
            
            // Check if property has buildings
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) {
                return { success: false, error: 'Cannot trade properties with buildings. Sell buildings first.' };
            }
            
            // Check if property is mortgaged
            if (state.isPropertyMortgaged(propId)) {
                return { success: false, error: 'Cannot trade mortgaged properties. Unmortgage first.' };
            }
        }
        
        // Validate recipient owns all properties they're offering
        const recipientOwnedProps = state.getPlayerProperties(recipientSlot);
        for (const propId of recipientProperties) {
            if (!recipientOwnedProps.includes(propId)) {
                return { success: false, error: 'Recipient does not own all properties they are offering' };
            }
            
            // Check if property has buildings
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) {
                return { success: false, error: 'Cannot trade properties with buildings. Recipient must sell buildings first.' };
            }
            
            // Check if property is mortgaged
            if (state.isPropertyMortgaged(propId)) {
                return { success: false, error: 'Cannot trade mortgaged properties. Recipient must unmortgage first.' };
            }
        }
        
        // Validate initiator can afford the money they're offering
        if (initiatorMoney > 0 && !state.canAfford(initiatorSlot, initiatorMoney)) {
            return { success: false, error: 'Insufficient credits to make this offer' };
        }
        
        // Validate recipient can afford the money they're offering
        if (recipientMoney > 0 && !state.canAfford(recipientSlot, recipientMoney)) {
            return { success: false, error: 'Recipient cannot afford the money they are offering' };
        }
        
        // Check if there's already a pending trade between these players
        const existingTrade = this.getTradeOffer(state, initiatorSlot, recipientSlot);
        if (existingTrade) {
            // Update existing trade
            existingTrade.initiatorProperties = initiatorProperties;
            existingTrade.recipientProperties = recipientProperties;
            existingTrade.initiatorMoney = initiatorMoney;
            existingTrade.recipientMoney = recipientMoney;
            existingTrade.status = 'pending';
            existingTrade.lastUpdated = Date.now();
            
            return { success: true, tradeOffer: existingTrade };
        }
        
        // Create new trade offer
        const tradeOffer: TradeOffer = {
            id: `trade-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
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
                (trade.initiatorSlot === initiatorSlot && trade.recipientSlot === recipientSlot) ||
                (trade.initiatorSlot === recipientSlot && trade.recipientSlot === initiatorSlot)
        );
    }
    
    /**
     * Get all trade offers for a player (as initiator or recipient)
     */
    static getPlayerTrades(state: GalactopolyGameState, playerSlot: number): TradeOffer[] {
        if (!state.state.pendingTrades) return [];
        
        return state.state.pendingTrades.filter(
            trade => trade.initiatorSlot === playerSlot || trade.recipientSlot === playerSlot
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
        if (trade.initiatorSlot !== acceptingPlayerSlot && trade.recipientSlot !== acceptingPlayerSlot) {
            return { success: false, error: 'You are not part of this trade' };
        }
        
        // Re-validate trade (properties might have been sold, mortgaged, etc. since offer was made)
        const initiatorOwnedProps = state.getPlayerProperties(trade.initiatorSlot);
        for (const propId of trade.initiatorProperties) {
            if (!initiatorOwnedProps.includes(propId)) {
                return { success: false, error: 'Initiator no longer owns all offered properties' };
            }
            
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) {
                return { success: false, error: 'Initiator has buildings on offered properties' };
            }
            
            if (state.isPropertyMortgaged(propId)) {
                return { success: false, error: 'Initiator has mortgaged properties in trade' };
            }
        }
        
        const recipientOwnedProps = state.getPlayerProperties(trade.recipientSlot);
        for (const propId of trade.recipientProperties) {
            if (!recipientOwnedProps.includes(propId)) {
                return { success: false, error: 'Recipient no longer owns all offered properties' };
            }
            
            const { colonies, cities } = state.getBuildingCount(propId);
            if (colonies > 0 || cities > 0) {
                return { success: false, error: 'Recipient has buildings on offered properties' };
            }
            
            if (state.isPropertyMortgaged(propId)) {
                return { success: false, error: 'Recipient has mortgaged properties in trade' };
            }
        }
        
        // Validate both players can afford their money contributions
        if (trade.initiatorMoney > 0 && !state.canAfford(trade.initiatorSlot, trade.initiatorMoney)) {
            return { success: false, error: 'Initiator cannot afford the money in this trade' };
        }
        
        if (trade.recipientMoney > 0 && !state.canAfford(trade.recipientSlot, trade.recipientMoney)) {
            return { success: false, error: 'Recipient cannot afford the money in this trade' };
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
        if (trade.initiatorSlot !== rejectingPlayerSlot && trade.recipientSlot !== rejectingPlayerSlot) {
            return { success: false, error: 'You are not part of this trade' };
        }
        
        // Remove trade from pending trades
        state.state.pendingTrades.splice(tradeIndex, 1);
        
        return { success: true };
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
        newRecipientMoney: number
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
        if (trade.recipientSlot !== negotiatingPlayerSlot) {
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
            newRecipientMoney // Money from new recipient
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
        if (trade.initiatorSlot !== cancelingPlayerSlot) {
            return { success: false, error: 'Only the initiator can cancel a trade' };
        }
        
        // Remove trade from pending trades
        state.state.pendingTrades.splice(tradeIndex, 1);
        
        return { success: true };
    }
}

