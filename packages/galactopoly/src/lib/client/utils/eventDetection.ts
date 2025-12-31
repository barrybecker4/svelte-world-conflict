/**
 * Event Detection Utilities
 * Functions to detect and format player events from various sources
 */

import type { AiAction } from '$lib/server/ai/AiDecisionMaker';
import type { GalactopolyGameStateData, Player, TokenType } from '$lib/game/entities/gameTypes';
import type { PlayerEvent, PlayerEventType } from '$lib/client/stores/playerEventStore';
import { formatCredits } from '$lib/formatUtils';

/**
 * Convert an AI action to a player event
 */
export function aiActionToPlayerEvent(
    aiAction: AiAction,
    player: Player,
    gameState: GalactopolyGameStateData
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> | null {
    // Only track major actions, skip 'none' type
    if (aiAction.type === 'none') {
        return null;
    }

    const message = aiAction.message || formatAiActionMessage(aiAction, player, gameState);

    return {
        playerSlotIndex: player.slotIndex,
        playerName: player.name,
        playerToken: player.token,
        eventType: aiAction.type as PlayerEventType,
        message
    };
}

/**
 * Format an AI action message if one isn't provided
 */
function formatAiActionMessage(
    action: AiAction,
    player: Player,
    gameState: GalactopolyGameStateData
): string {
    switch (action.type) {
        case 'buy-property':
            const propertyPrice = action.propertyId 
                ? getPropertyPrice(gameState, action.propertyId)
                : 0;
            return `${player.name} buys ${action.propertyName || 'property'} for ${formatCredits(propertyPrice)}`;
        
        case 'decline-property':
            return `${player.name} declines to buy ${action.propertyName || 'property'}`;
        
        case 'pay-rent':
            return `${player.name} pays ${action.ownerName || 'player'} ${formatCredits(action.rent || 0)} credits in rent${action.propertyName ? ` for ${action.propertyName}` : ''}`;
        
        case 'pay-tax':
            const taxName = action.taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
            return `${player.name} pays ${formatCredits(action.taxAmount || 0)} credits in ${taxName}`;
        
        case 'draw-card':
            const cardTypeName = action.cardType === 'random-events' ? 'Random Events' : 'Social Admin';
            return `${player.name} draws a ${cardTypeName} card`;
        
        default:
            return `${player.name} takes action`;
    }
}

/**
 * Get property price from game state
 */
function getPropertyPrice(gameState: GalactopolyGameStateData, propertyId: number): number {
    const property = gameState.properties.find(p => p.id === propertyId);
    if (!property) return 0;
    
    const basePrice = property.price || 0;
    const multiplier = gameState.settings?.planetsCostMultiple || 1;
    return Math.floor(basePrice * multiplier);
}

/**
 * Create a player event for a property purchase
 */
export function createBuyPropertyEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    propertyName: string,
    price: number
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType: 'buy-property',
        message: `${playerName} buys ${propertyName} for ${formatCredits(price)}`
    };
}

/**
 * Create a player event for declining to buy a property
 */
export function createDeclinePropertyEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    propertyName: string
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType: 'decline-property',
        message: `${playerName} declines to buy ${propertyName}`
    };
}

/**
 * Create a player event for paying rent
 */
export function createPayRentEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    ownerName: string,
    rent: number,
    propertyName?: string
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType: 'pay-rent',
        message: `${playerName} pays ${ownerName} ${formatCredits(rent)} credits in rent${propertyName ? ` for ${propertyName}` : ''}`
    };
}

/**
 * Create a player event for paying tax
 */
export function createPayTaxEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    taxAmount: number,
    taxType: 'wealth-tax' | 'luxury-tax'
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    const taxName = taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType: 'pay-tax',
        message: `${playerName} pays ${formatCredits(taxAmount)} credits in ${taxName}`
    };
}

/**
 * Create a player event for drawing a card
 */
export function createDrawCardEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    cardType: 'random-events' | 'social-admin'
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    const cardTypeName = cardType === 'random-events' ? 'Random Events' : 'Social Admin';
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType: 'draw-card',
        message: `${playerName} draws a ${cardTypeName} card`
    };
}

/**
 * Create a player event for a jail action
 */
export function createJailActionEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    action: 'pay' | 'use-card' | 'roll-doubles',
    success?: boolean
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    let message: string;
    if (action === 'pay') {
        message = `${playerName} pays 50 credits to get out of jail`;
    } else if (action === 'use-card') {
        message = `${playerName} uses a Get Out of Jail Free card`;
    } else {
        // roll-doubles
        if (success) {
            message = `${playerName} rolls doubles and gets out of jail`;
        } else {
            message = `${playerName} attempts to roll doubles`;
        }
    }
    
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType: 'jail-action',
        message
    };
}

/**
 * Get player from game state by slot index
 */
export function getPlayerBySlot(
    gameState: GalactopolyGameStateData,
    slotIndex: number
): Player | undefined {
    return gameState.players.find(p => p.slotIndex === slotIndex);
}

