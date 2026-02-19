/**
 * Game action API methods
 * Handles core gameplay actions: roll dice, buy property, pay rent, etc.
 */

import type { GameApiClient } from '../GameApiClient';

/**
 * Roll dice
 */
export async function rollDice(this: GameApiClient, playerId: string): Promise<any> {
    return this.makeRequest(
        '/roll',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        },
        'Failed to roll dice'
    );
}

/**
 * Buy a property
 */
export async function buyProperty(this: GameApiClient, playerId: string, propertyId: number): Promise<any> {
    return this.makeRequest(
        '/buy-property',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId })
        },
        'Failed to buy property'
    );
}

/**
 * End current turn
 */
export async function endTurn(this: GameApiClient, playerId: string): Promise<any> {
    return this.makeRequest(
        '/end-turn',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        },
        'Failed to end turn'
    );
}

/**
 * Pay rent for a property
 */
export async function payRent(
    this: GameApiClient,
    playerId: string,
    propertyId: number,
    diceRoll?: number
): Promise<any> {
    return this.makeRequest(
        '/pay-rent',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, diceRoll })
        },
        'Failed to pay rent'
    );
}

/**
 * Draw a card
 */
export async function drawCard(
    this: GameApiClient,
    playerId: string,
    cardType: 'random-events' | 'social-admin'
): Promise<any> {
    return this.makeRequest(
        '/draw-card',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, cardType })
        },
        'Failed to draw card'
    );
}

/**
 * Decline to buy a property
 */
export async function declineProperty(this: GameApiClient, playerId: string, propertyId: number): Promise<any> {
    return this.makeRequest(
        '/decline-property',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId })
        },
        'Failed to decline property'
    );
}

/**
 * Execute a card action
 */
export async function executeCardAction(this: GameApiClient, playerId: string, card: any): Promise<any> {
    return this.makeRequest(
        '/execute-card-action',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, card })
        },
        'Failed to execute card action'
    );
}

/**
 * Perform a jail action
 */
export async function jailAction(
    this: GameApiClient,
    playerId: string,
    action: 'pay' | 'use-card' | 'roll-doubles'
): Promise<any> {
    return this.makeRequest(
        '/jail-action',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, action })
        },
        'Failed to execute jail action'
    );
}

/**
 * Declare bankruptcy
 */
export async function bankrupt(this: GameApiClient, playerId: string): Promise<any> {
    return this.makeRequest(
        '/bankrupt',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        },
        'Failed to declare bankruptcy'
    );
}
