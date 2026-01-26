/**
 * Building and property management API methods
 * Handles building construction, selling, and mortgaging
 */

import type { GameApiClient } from '../GameApiClient';

/**
 * Mortgage or unmortgage a property
 */
export async function mortgageProperty(
    this: GameApiClient,
    playerId: string,
    propertyId: number,
    action: 'mortgage' | 'unmortgage'
): Promise<any> {
    return this.makeRequest(
        '/mortgage',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action })
        },
        'Failed to mortgage property'
    );
}

/**
 * Build a colony on a property
 */
export async function buildColony(this: GameApiClient, playerId: string, propertyId: number): Promise<any> {
    return this.makeRequest(
        '/building',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action: 'buildColony' })
        },
        'Failed to build colony'
    );
}

/**
 * Build a city on a property
 */
export async function buildCity(this: GameApiClient, playerId: string, propertyId: number): Promise<any> {
    return this.makeRequest(
        '/building',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action: 'buildCity' })
        },
        'Failed to build city'
    );
}

/**
 * Sell a building from a property
 */
export async function sellBuilding(this: GameApiClient, playerId: string, propertyId: number): Promise<any> {
    return this.makeRequest(
        '/building',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId, action: 'sellBuilding' })
        },
        'Failed to sell building'
    );
}

/**
 * Sell a property to the bank
 */
export async function sellPropertyToBank(this: GameApiClient, playerId: string, propertyId: number): Promise<any> {
    return this.makeRequest(
        '/sell-property',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, propertyId })
        },
        'Failed to sell property'
    );
}
