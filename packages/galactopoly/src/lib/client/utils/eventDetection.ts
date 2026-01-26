/**
 * Event Detection Utilities
 * Functions to detect and format player events from various sources
 */

import type { AiAction } from '$lib/server/ai/AiDecisionMaker';
import type { GalactopolyGameStateData, Player, TokenType } from '$lib/game/entities/gameTypes';
import type { PlayerEvent, PlayerEventType } from '$lib/client/stores/playerEventStore';
import { formatCredits } from '$lib/utils/formatUtils';

/**
 * Helper to create base event structure
 */
function createBaseEvent(
    playerSlotIndex: number,
    playerName: string,
    playerToken: TokenType,
    eventType: PlayerEventType,
    message: string
): Omit<PlayerEvent, 'id' | 'timestamp' | 'isNew'> {
    return {
        playerSlotIndex,
        playerName,
        playerToken,
        eventType,
        message
    };
}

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

    return createBaseEvent(
        player.slotIndex,
        player.name,
        player.token,
        aiAction.type as PlayerEventType,
        message
    );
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
            const propertyName = action.propertyName || 'property';
            return `<strong>${player.name}</strong> buys <strong>${propertyName}</strong> for ${formatCredits(propertyPrice)}`;
        
        case 'decline-property':
            const declinedPropertyName = action.propertyName || 'property';
            return `<strong>${player.name}</strong> declines to buy <strong>${declinedPropertyName}</strong>`;
        
        case 'pay-rent':
            const ownerName = action.ownerName || 'player';
            const rentPropertyName = action.propertyName ? ` for <strong>${action.propertyName}</strong>` : '';
            return `<strong>${player.name}</strong> pays <strong>${ownerName}</strong> ${formatCredits(action.rent || 0)} credits in rent${rentPropertyName}`;
        
        case 'pay-tax':
            const taxName = action.taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
            return `<strong>${player.name}</strong> pays ${formatCredits(action.taxAmount || 0)} credits in ${taxName}`;
        
        case 'draw-card':
            const cardTypeName = action.cardType === 'random-events' ? 'Random Events' : 'Social Admin';
            return `<strong>${player.name}</strong> draws a ${cardTypeName} card`;
        
        case 'trade-offer':
            return action.message || `<strong>${player.name}</strong> proposes a trade`;
        
        case 'trade-accept':
            return `<strong>${player.name}</strong> accepts the trade offer`;
        
        case 'trade-reject':
            return `<strong>${player.name}</strong> rejects the trade offer`;
        
        case 'bankrupt':
            return action.message || `<strong>${player.name}</strong> goes bankrupt and is eliminated`;
        
        default:
            return `<strong>${player.name}</strong> takes action`;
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
    return createBaseEvent(
        playerSlotIndex,
        playerName,
        playerToken,
        'buy-property',
        `<strong>${playerName}</strong> buys <strong>${propertyName}</strong> for ${formatCredits(price)}`
    );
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
    return createBaseEvent(
        playerSlotIndex,
        playerName,
        playerToken,
        'decline-property',
        `<strong>${playerName}</strong> declines to buy <strong>${propertyName}</strong>`
    );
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
    const propertyPart = propertyName ? ` for <strong>${propertyName}</strong>` : '';
    return createBaseEvent(
        playerSlotIndex,
        playerName,
        playerToken,
        'pay-rent',
        `<strong>${playerName}</strong> pays <strong>${ownerName}</strong> ${formatCredits(rent)} credits in rent${propertyPart}`
    );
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
    return createBaseEvent(
        playerSlotIndex,
        playerName,
        playerToken,
        'pay-tax',
        `<strong>${playerName}</strong> pays ${formatCredits(taxAmount)} credits in ${taxName}`
    );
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
    return createBaseEvent(
        playerSlotIndex,
        playerName,
        playerToken,
        'draw-card',
        `<strong>${playerName}</strong> draws a ${cardTypeName} card`
    );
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
        message = `<strong>${playerName}</strong> pays 50 credits to get out of jail`;
    } else if (action === 'use-card') {
        message = `<strong>${playerName}</strong> uses a Get Out of Jail Free card`;
    } else {
        // roll-doubles
        if (success) {
            message = `<strong>${playerName}</strong> rolls doubles and gets out of jail`;
        } else {
            message = `<strong>${playerName}</strong> attempts to roll doubles`;
        }
    }
    
    return createBaseEvent(
        playerSlotIndex,
        playerName,
        playerToken,
        'jail-action',
        message
    );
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

