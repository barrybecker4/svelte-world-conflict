/**
 * Trade API methods
 * Handles player-to-player trades
 */

import type { GameApiClient } from '../GameApiClient';

/**
 * Offer a trade to another player
 */
export async function offerTrade(
    this: GameApiClient,
    playerId: string,
    recipientSlot: number,
    initiatorProperties: number[],
    recipientProperties: number[],
    initiatorMoney: number,
    recipientMoney: number
): Promise<any> {
    return this.makeRequest(
        '/trade/offer',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerId,
                recipientSlot,
                initiatorProperties,
                recipientProperties,
                initiatorMoney,
                recipientMoney
            })
        },
        'Failed to offer trade'
    );
}

/**
 * Accept a trade offer
 */
export async function acceptTrade(this: GameApiClient, playerId: string, tradeId: string): Promise<any> {
    return this.makeRequest(
        '/trade/accept',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, tradeId })
        },
        'Failed to accept trade'
    );
}

/**
 * Reject a trade offer
 */
export async function rejectTrade(this: GameApiClient, playerId: string, tradeId: string): Promise<any> {
    return this.makeRequest(
        '/trade/reject',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, tradeId })
        },
        'Failed to reject trade'
    );
}

/**
 * Negotiate/update a trade offer
 */
export async function negotiateTrade(
    this: GameApiClient,
    playerId: string,
    tradeId: string,
    newInitiatorProperties: number[],
    newRecipientProperties: number[],
    newInitiatorMoney: number,
    newRecipientMoney: number
): Promise<any> {
    return this.makeRequest(
        '/trade/negotiate',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                playerId,
                tradeId,
                newInitiatorProperties,
                newRecipientProperties,
                newInitiatorMoney,
                newRecipientMoney
            })
        },
        'Failed to negotiate trade'
    );
}
