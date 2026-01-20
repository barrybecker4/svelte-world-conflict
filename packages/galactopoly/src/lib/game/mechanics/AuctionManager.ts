/**
 * Auction Manager
 * Handles property auction mechanics when a player declines to buy
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { AuctionState, AuctionBid } from '../entities/gameTypes';
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import { PropertyManager } from './PropertyManager';
import { getActivePlayers } from './playerUtils';

const AUCTION_DURATION_MS = 30000; // 30 seconds
const BID_EXTENSION_MS = 5000; // 5 seconds after last bid

/**
 * Get property name by ID (handles all property types)
 */
function getPropertyName(propertyId: number): string {
    const property = getPropertyById(propertyId);
    if (property) {
        return property.name;
    }

    const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
    if (spaceport) {
        return spaceport.name;
    }

    const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
    if (utility) {
        return utility.name;
    }

    return 'property';
}

export class AuctionManager {
    /**
     * Start an auction for a property
     */
    static startAuction(
        state: GalactopolyGameState,
        propertyId: number,
        originalLanderSlot: number
    ): { success: boolean; error?: string; auction?: AuctionState } {
        // Check if property is already owned
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== undefined) {
            return { success: false, error: 'Property is already owned' };
        }

        // Check if there's already an active auction
        if (state.state.activeAuction) {
            return { success: false, error: 'An auction is already in progress' };
        }

        const propertyName = getPropertyName(propertyId);
        const now = Date.now();

        const auction: AuctionState = {
            propertyId,
            propertyName,
            currentBid: 1,
            highestBidderSlot: null,
            startTime: now,
            lastBidTime: null,
            bids: [],
            originalLanderSlot,
            passedPlayers: []
        };

        state.state.activeAuction = auction;

        return { success: true, auction };
    }

    /**
     * Place a bid in an active auction
     */
    static placeBid(
        state: GalactopolyGameState,
        playerSlot: number,
        amount: number
    ): { success: boolean; error?: string } {
        const auction = state.state.activeAuction;
        if (!auction) {
            return { success: false, error: 'No active auction' };
        }

        // Validate bid amount (must be greater than current bid)
        if (amount <= auction.currentBid) {
            return { success: false, error: `Bid must be greater than current bid of ${auction.currentBid}` };
        }

        // Check if player has enough cash
        const playerCredits = state.getPlayerCredits(playerSlot);
        if (playerCredits < amount) {
            return { success: false, error: 'Insufficient credits' };
        }

        // Check if property is still unowned (race condition check)
        const owner = state.getPropertyOwner(auction.propertyId);
        if (owner !== undefined) {
            return { success: false, error: 'Property is no longer available' };
        }

        // Record the bid
        const now = Date.now();
        const bid: AuctionBid = {
            playerSlot,
            amount,
            timestamp: now
        };

        auction.bids.push(bid);
        auction.currentBid = amount;
        auction.highestBidderSlot = playerSlot;
        auction.lastBidTime = now;

        return { success: true };
    }

    /**
     * Pass on the auction (player is out)
     */
    static passOnAuction(
        state: GalactopolyGameState,
        playerSlot: number
    ): { success: boolean; error?: string } {
        const auction = state.state.activeAuction;
        if (!auction) {
            return { success: false, error: 'No active auction' };
        }

        // Check if player already passed
        if (auction.passedPlayers.includes(playerSlot)) {
            return { success: false, error: 'You have already passed' };
        }

        // Add player to passed list
        auction.passedPlayers.push(playerSlot);

        return { success: true };
    }

    /**
     * Check if only one player remains in the auction
     */
    static checkOnlyOnePlayerRemaining(state: GalactopolyGameState): boolean {
        const auction = state.state.activeAuction;
        if (!auction) {
            return false;
        }

        // Get all active players (not eliminated)
        const activePlayers = getActivePlayers(state).map(p => p.slotIndex);

        // Count players who haven't passed
        const remainingPlayers = activePlayers.filter(
            slot => !auction.passedPlayers.includes(slot)
        );

        return remainingPlayers.length === 1;
    }

    /**
     * Check if auction should end (30s total OR 5s since last bid OR only one player remains)
     */
    static checkAuctionExpired(state: GalactopolyGameState): boolean {
        const auction = state.state.activeAuction;
        if (!auction) {
            return false;
        }

        // Check if only one player remains
        if (this.checkOnlyOnePlayerRemaining(state)) {
            return true;
        }

        const now = Date.now();
        const elapsed = now - auction.startTime;

        // Check if 30 seconds have passed
        if (elapsed >= AUCTION_DURATION_MS) {
            return true;
        }

        // Check if 5 seconds have passed since last bid (and there was at least one bid)
        if (auction.lastBidTime !== null) {
            const timeSinceLastBid = now - auction.lastBidTime;
            if (timeSinceLastBid >= BID_EXTENSION_MS) {
                return true;
            }
        }

        return false;
    }

    /**
     * Get remaining time in milliseconds
     */
    static getTimeRemaining(state: GalactopolyGameState): number {
        const auction = state.state.activeAuction;
        if (!auction) {
            return 0;
        }

        const now = Date.now();
        const elapsed = now - auction.startTime;
        const timeRemainingFromStart = Math.max(0, AUCTION_DURATION_MS - elapsed);

        // If there was a bid, also check the 5-second extension
        if (auction.lastBidTime !== null) {
            const timeSinceLastBid = now - auction.lastBidTime;
            const timeRemainingFromBid = Math.max(0, BID_EXTENSION_MS - timeSinceLastBid);
            
            // Return the maximum (whichever comes later)
            return Math.max(timeRemainingFromStart, timeRemainingFromBid);
        }

        return timeRemainingFromStart;
    }

    /**
     * End the auction and determine winner
     */
    static endAuction(
        state: GalactopolyGameState
    ): { 
        success: boolean; 
        error?: string; 
        winnerSlot?: number; 
        winningBid?: number;
        propertyId?: number;
    } {
        const auction = state.state.activeAuction;
        if (!auction) {
            return { success: false, error: 'No active auction' };
        }

        const propertyId = auction.propertyId;
        let winnerSlot: number;
        let winningBid: number;

        // If no bids were placed, property goes to original lander
        if (auction.bids.length === 0) {
            winnerSlot = auction.originalLanderSlot;
            winningBid = 0; // Free for original lander
        } else {
            // Highest bidder wins
            winnerSlot = auction.highestBidderSlot!;
            winningBid = auction.currentBid;
        }

        // Check if property is still unowned (race condition check)
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== undefined) {
            // Property was already purchased, clear auction and return error
            state.state.activeAuction = undefined;
            return { success: false, error: 'Property is no longer available' };
        }

        // Transfer property to winner
        if (winningBid > 0) {
            // Winner pays the bid amount
            const result = PropertyManager.buyPropertyAtPrice(state, winnerSlot, propertyId, winningBid);
            if (!result.success) {
                // If purchase fails, clear auction and return error
                state.state.activeAuction = undefined;
                return { success: false, error: result.error || 'Failed to transfer property' };
            }
        } else {
            // Original lander gets it for free (no payment)
            state.addProperty(winnerSlot, propertyId);
        }

        // Clear auction state
        state.state.activeAuction = undefined;

        return {
            success: true,
            winnerSlot,
            winningBid,
            propertyId
        };
    }
}
