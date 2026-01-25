/**
 * AI Auction Strategy
 * Handles AI decision logic for bidding in property auctions
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { getPropertyByAnyType, getPropertyPrice } from '$lib/game/mechanics/propertyUtils';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';
import type { Property, SpacePort, Utility } from '$lib/game/entities/gameTypes';
import { getActivePlayers } from '$lib/game/mechanics/playerUtils';
import type { AiDifficulty } from './AiDecisionMaker';
import { logger } from 'multiplayer-framework/shared';

export class AiAuctionStrategy {
    /**
     * Get all properties in the same set as the given property
     */
    private static getPropertySet(propertyId: number): number[] {
        const property = getPropertyByAnyType(propertyId);
        if (!property) {
            return [];
        }

        // Regular properties: group by color
        if (property.type === 'property') {
            const planetProperty = property as Property;
            const color = planetProperty.color;
            // We need to get all properties of this color from the game state
            // For now, we'll need to pass state to this method
            return []; // Will be handled in calling method
        }

        // Spaceports: all 4 spaceports
        if (property.type === 'spaceport') {
            return SPACEPORT_PROPERTIES.map(sp => sp.id);
        }

        // Utilities: both utilities
        if (property.type === 'utility') {
            return UTILITY_PROPERTIES.map(u => u.id);
        }

        return [];
    }

    /**
     * Get all properties in the same set as the given property (with state access)
     */
    private static getPropertySetWithState(
        state: GalactopolyGameState,
        propertyId: number
    ): number[] {
        const property = getPropertyByAnyType(propertyId);
        if (!property) {
            return [];
        }

        // Regular properties: group by color
        if (property.type === 'property') {
            const planetProperty = property as Property;
            const color = planetProperty.color;
            return state.state.properties
                .filter(p => p.color === color)
                .map(p => p.id);
        }

        // Spaceports: all 4 spaceports
        if (property.type === 'spaceport') {
            return SPACEPORT_PROPERTIES.map(sp => sp.id);
        }

        // Utilities: both utilities
        if (property.type === 'utility') {
            return UTILITY_PROPERTIES.map(u => u.id);
        }

        return [];
    }

    /**
     * Count how many properties in the set are owned (excluding the auction property)
     */
    private static countOwnedPropertiesInSet(
        state: GalactopolyGameState,
        propertySet: number[],
        auctionPropertyId: number
    ): { aiOwned: number; otherOwned: number } {
        let aiOwned = 0;
        let otherOwned = 0;

        for (const propId of propertySet) {
            // Skip the auction property itself
            if (propId === auctionPropertyId) {
                continue;
            }

            const owner = state.getPropertyOwner(propId);
            if (owner !== undefined) {
                // Count as owned by someone (we'll check if it's the AI player in the calling method)
                otherOwned++;
            }
        }

        return { aiOwned, otherOwned };
    }

    /**
     * Count how many properties in the set are owned by the AI player or others
     */
    private static countOwnedPropertiesInSetForPlayer(
        state: GalactopolyGameState,
        propertySet: number[],
        auctionPropertyId: number,
        aiPlayerSlot: number
    ): { aiOwned: number; otherOwned: number } {
        let aiOwned = 0;
        let otherOwned = 0;

        for (const propId of propertySet) {
            // Skip the auction property itself
            if (propId === auctionPropertyId) {
                continue;
            }

            const owner = state.getPropertyOwner(propId);
            if (owner === aiPlayerSlot) {
                aiOwned++;
            } else if (owner !== undefined) {
                otherOwned++;
            }
        }

        return { aiOwned, otherOwned };
    }

    /**
     * Calculate maximum bid for Easy AI
     */
    private static calculateEasyMaxBid(
        retailPrice: number,
        currentBid: number,
        playerCredits: number
    ): number | null {
        const maxBidPrice = Math.floor(retailPrice * 0.5); // 50% of retail
        const minRetain = 500;

        // Must be able to retain at least $500
        if (playerCredits < minRetain) {
            return null; // Can't afford to bid
        }

        // Calculate max bid considering retention requirement
        const maxAffordableBid = playerCredits - minRetain;

        // Calculate the maximum we're willing/able to bid
        const absoluteMaxBid = Math.min(maxBidPrice, maxAffordableBid);

        // Must bid at least $20 more than current bid
        const proposedBid = currentBid + 20;

        // Can't bid more than our absolute max
        if (proposedBid > absoluteMaxBid) {
            return null; // Can't afford the minimum increment
        }

        // Bid the proposed amount (or less if we can't afford it, but we already checked)
        return proposedBid;
    }

    /**
     * Calculate maximum bid for Medium AI
     */
    private static calculateMediumMaxBid(
        retailPrice: number,
        currentBid: number,
        playerCredits: number
    ): number | null {
        const maxBidPrice = retailPrice; // Up to retail price
        const minRetain = 400;

        // Must be able to retain at least $400
        if (playerCredits < minRetain) {
            return null; // Can't afford to bid
        }

        // Calculate max bid considering retention requirement
        const maxAffordableBid = playerCredits - minRetain;

        // Calculate the maximum we're willing/able to bid
        const absoluteMaxBid = Math.min(maxBidPrice, maxAffordableBid);

        // Must bid at least $10 more than current bid
        const proposedBid = currentBid + 10;

        // Can't bid more than our absolute max
        if (proposedBid > absoluteMaxBid) {
            return null; // Can't afford the minimum increment
        }

        // Bid the proposed amount (or less if we can't afford it, but we already checked)
        return proposedBid;
    }

    /**
     * Calculate maximum bid for Hard AI based on set ownership
     */
    private static calculateHardMaxBid(
        retailPrice: number,
        currentBid: number,
        playerCredits: number,
        aiOwned: number,
        otherOwned: number,
        totalSetSize: number
    ): number | null {
        const minRetain = 200;

        // Must be able to retain at least $200
        if (playerCredits < minRetain) {
            return null; // Can't afford to bid
        }

        // Calculate max bid considering retention requirement
        const maxAffordableBid = playerCredits - minRetain;

        let maxBidPrice: number;
        const totalOwned = aiOwned + otherOwned;

        // Determine max bid based on set ownership
        if (totalOwned === 0) {
            // No one owns any other properties in the set
            maxBidPrice = Math.floor(retailPrice * 1.5); // 150% of retail
        } else if (totalOwned === 1) {
            // AI or another player owns 1 property in the set
            maxBidPrice = Math.floor(retailPrice * 2.0); // 200% of retail
        } else {
            // Someone owns 2+ properties, OR it's a 2-property set and someone owns the other
            if (totalSetSize === 2 && totalOwned >= 1) {
                // 2-property set and someone owns the other property
                maxBidPrice = Math.floor(retailPrice * 3.0); // 300% of retail
            } else if (totalOwned >= 2) {
                // Someone owns 2+ properties in the set
                maxBidPrice = Math.floor(retailPrice * 3.0); // 300% of retail
            } else {
                maxBidPrice = Math.floor(retailPrice * 2.0); // Default to 200% (shouldn't reach here)
            }
        }

        // Calculate max bid
        const maxBid = Math.min(maxBidPrice, maxAffordableBid);

        if (maxBid <= currentBid) {
            return null; // Can't bid more than current
        }

        // Hard AI bids strategically - bid just enough to stay competitive
        // But not more than the max
        const proposedBid = Math.min(currentBid + 1, maxBid);

        return proposedBid;
    }

    /**
     * Determine if AI should bid and calculate the bid amount
     */
    private static shouldBid(
        state: GalactopolyGameState,
        playerSlot: number,
        difficulty: AiDifficulty,
        auctionPropertyId: number,
        currentBid: number
    ): { shouldBid: boolean; bidAmount: number | null } {
        const player = state.getPlayerBySlot(playerSlot);
        if (!player) {
            return { shouldBid: false, bidAmount: null };
        }

        const playerCredits = state.getPlayerCredits(playerSlot);

        // Get retail price (base price, not adjusted)
        const retailPrice = getPropertyPrice(auctionPropertyId);
        if (retailPrice === 0) {
            return { shouldBid: false, bidAmount: null };
        }

        // Check if player can afford the minimum bid
        if (playerCredits <= currentBid) {
            return { shouldBid: false, bidAmount: null };
        }

        let maxBid: number | null = null;

        if (difficulty === 'easy') {
            maxBid = this.calculateEasyMaxBid(retailPrice, currentBid, playerCredits);
        } else if (difficulty === 'medium') {
            maxBid = this.calculateMediumMaxBid(retailPrice, currentBid, playerCredits);
        } else if (difficulty === 'hard') {
            // Get property set and count ownership
            const propertySet = this.getPropertySetWithState(state, auctionPropertyId);
            const { aiOwned, otherOwned } = this.countOwnedPropertiesInSetForPlayer(
                state,
                propertySet,
                auctionPropertyId,
                playerSlot
            );
            const totalSetSize = propertySet.length;

            maxBid = this.calculateHardMaxBid(
                retailPrice,
                currentBid,
                playerCredits,
                aiOwned,
                otherOwned,
                totalSetSize
            );
        }

        if (maxBid === null || maxBid <= currentBid) {
            return { shouldBid: false, bidAmount: null };
        }

        return { shouldBid: true, bidAmount: maxBid };
    }

    /**
     * Process AI auction bids for all AI players
     * This should be called after an auction starts or after a bid is placed
     */
    static processAiAuctionBids(
        state: GalactopolyGameState
    ): { gameState: GalactopolyGameState; events: any[] } {
        const events: any[] = [];
        const auction = state.state.activeAuction;

        if (!auction) {
            return { gameState: state, events };
        }

        // Get all active players (not eliminated)
        const activePlayers = getActivePlayers(state);

        // Filter to AI players who haven't passed
        const aiPlayers = activePlayers.filter(
            player => player.isAI && !auction.passedPlayers.includes(player.slotIndex)
        );

        // Process each AI player
        for (const player of aiPlayers) {
            // Skip if this player is the current highest bidder (they don't need to bid again)
            if (auction.highestBidderSlot === player.slotIndex) {
                continue;
            }

            const difficulty = (player.difficulty || 'medium') as AiDifficulty;
            const { shouldBid, bidAmount } = this.shouldBid(
                state,
                player.slotIndex,
                difficulty,
                auction.propertyId,
                auction.currentBid
            );

            if (shouldBid && bidAmount !== null) {
                // Place bid
                const bidResult = AuctionManager.placeBid(state, player.slotIndex, bidAmount);
                if (bidResult.success) {
                    const propertyName = auction.propertyName;
                    events.push({
                        type: 'auction-bid',
                        playerSlot: player.slotIndex,
                        playerName: player.name,
                        playerToken: player.token,
                        message: `<strong>${player.name}</strong> bids <strong>${bidAmount} credits</strong> on <strong>${propertyName}</strong>`
                    });

                    logger.debug(`[AI Auction] ${player.name} (${difficulty}) bids ${bidAmount} on ${propertyName}`);
                } else {
                    // If bid failed, AI should pass
                    AuctionManager.passOnAuction(state, player.slotIndex);
                    logger.debug(`[AI Auction] ${player.name} (${difficulty}) passes on auction (bid failed)`);
                }
            } else {
                // AI should pass
                AuctionManager.passOnAuction(state, player.slotIndex);
                logger.debug(`[AI Auction] ${player.name} (${difficulty}) passes on auction`);
            }
        }

        return { gameState: state, events };
    }
}
