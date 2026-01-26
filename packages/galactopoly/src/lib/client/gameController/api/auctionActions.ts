/**
 * Auction API methods
 * Handles property auctions
 */

import type { GameApiClient } from '../GameApiClient';

/**
 * Place a bid in an auction
 */
export async function placeAuctionBid(this: GameApiClient, playerId: string, amount: number): Promise<any> {
    return this.makeRequest(
        '/auction/bid',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId, amount })
        },
        'Failed to place bid'
    );
}

/**
 * Pass on an auction
 */
export async function passOnAuction(this: GameApiClient, playerId: string): Promise<any> {
    return this.makeRequest(
        '/auction/pass',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
        },
        'Failed to pass on auction'
    );
}

/**
 * End the current auction
 */
export async function endAuction(this: GameApiClient): Promise<any> {
    return this.makeRequest(
        '/auction/end',
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        },
        'Failed to end auction'
    );
}
