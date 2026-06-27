/**
 * Card drawing and execution mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { Card } from '../entities/gameTypes';
import { getOtherActivePlayers } from './playerUtils';
import { getNearestUtilityPosition, getNearestSpaceportPosition } from '../constants/boardLayout';
import { calculateSpacesBetween, wouldPassHyperwarp } from '../constants/movementOrder';
import { addToLotteryPool } from '../utils/lotteryPoolUtils';

export class CardManager {
    /**
     * Draw a card from the specified deck
     */
    static drawCard(state: GalactopolyGameState, deckType: 'random-events' | 'social-admin'): Card {
        if (deckType === 'random-events') {
            const card = state.state.chanceCards[state.state.chanceDeckIndex];
            state.state.chanceDeckIndex = (state.state.chanceDeckIndex + 1) % state.state.chanceCards.length;
            return card;
        } else {
            const card = state.state.socialAdminCards[state.state.socialAdminDeckIndex];
            state.state.socialAdminDeckIndex =
                (state.state.socialAdminDeckIndex + 1) % state.state.socialAdminCards.length;
            return card;
        }
    }

    /**
     * Execute a card action
     */
    static executeCardAction(
        state: GalactopolyGameState,
        playerSlot: number,
        card: Card
    ): { success: boolean; newPosition?: number; credits?: number; error?: string } {
        const action = card.action;

        switch (action.type) {
            case 'move':
                return this.handleMoveAction(state, playerSlot, action);
            case 'money':
                return this.handleMoneyAction(state, playerSlot, action);
            case 'jail':
                return this.handleJailAction(state, playerSlot);
            case 'get-out-of-jail':
                return this.handleGetOutOfJailAction(state, playerSlot);
            case 'repairs':
                return this.handleRepairsAction(state, playerSlot, action);
            case 'lottery':
                return this.handleLotteryAction(state, playerSlot, action);
            default:
                return { success: false, error: 'Unknown card action' };
        }
    }

    /**
     * Handle move action
     */
    private static handleMoveAction(
        state: GalactopolyGameState,
        playerSlot: number,
        action: { targetSpace?: number; value?: number; moveToNearest?: 'utility' | 'spaceport' }
    ): { success: boolean; newPosition?: number; credits?: number; error?: string } {
        const currentPos = state.getPlayerPosition(playerSlot);
        let newPos: number | undefined;

        if (action.moveToNearest === 'utility') {
            newPos = getNearestUtilityPosition(currentPos);
        } else if (action.moveToNearest === 'spaceport') {
            newPos = getNearestSpaceportPosition(currentPos);
        } else if (action.targetSpace !== undefined) {
            newPos = action.targetSpace;
        }

        if (newPos !== undefined) {
            const spaces = calculateSpacesBetween(currentPos, newPos);
            if (spaces < 0) {
                return { success: false, error: 'Invalid position calculation' };
            }
            if (spaces === 0) {
                return { success: true, newPosition: currentPos };
            }
            const passedHyperwarp = wouldPassHyperwarp(currentPos, spaces);
            const newPosition = state.movePlayer(playerSlot, spaces);
            const credits = passedHyperwarp ? state.state.settings.hyperwarpPassingAmount : undefined;
            return { success: true, newPosition, credits };
        }
        if (action.value !== undefined) {
            // Move relative (backward if negative)
            const relPos = state.movePlayer(playerSlot, action.value);
            return { success: true, newPosition: relPos };
        }
        return { success: false, error: 'Invalid move action' };
    }

    /**
     * Handle money action
     */
    private static handleMoneyAction(
        state: GalactopolyGameState,
        playerSlot: number,
        action: { value?: number; payEachPlayer?: boolean; collectFromEachPlayer?: boolean }
    ): { success: boolean; credits?: number; error?: string } {
        if (action.value === undefined) {
            return { success: false, error: 'Invalid money action' };
        }

        // Handle "pay each player" actions
        if (action.payEachPlayer && action.value < 0) {
            const amount = Math.abs(action.value);

            // Get all other active players (excluding current player and eliminated players)
            const otherPlayers = getOtherActivePlayers(state, playerSlot);

            const totalAmount = amount * otherPlayers.length;

            // Card payments are mandatory - allow negative credits
            state.forceSubtractCredits(playerSlot, totalAmount);

            // Add amount to each other player
            for (const otherPlayer of otherPlayers) {
                state.addCredits(otherPlayer.slotIndex, amount);
            }

            return { success: true, credits: -totalAmount };
        }

        // Handle "collect from each player" actions
        if (action.collectFromEachPlayer && action.value > 0) {
            const amount = action.value;

            // Get all other active players (excluding current player and eliminated players)
            const otherPlayers = getOtherActivePlayers(state, playerSlot);

            let totalCollected = 0;

            // Collect amount from each other player
            for (const otherPlayer of otherPlayers) {
                // Check if other player can afford the payment
                if (state.canAfford(otherPlayer.slotIndex, amount)) {
                    state.subtractCredits(otherPlayer.slotIndex, amount);
                    totalCollected += amount;
                } else {
                    // If player can't afford full amount, collect what they have
                    const playerCredits = state.getPlayerCredits(otherPlayer.slotIndex);
                    if (playerCredits > 0) {
                        state.subtractCredits(otherPlayer.slotIndex, playerCredits);
                        totalCollected += playerCredits;
                    }
                }
            }

            // Add total collected to current player
            if (totalCollected > 0) {
                state.addCredits(playerSlot, totalCollected);
            }

            return { success: true, credits: totalCollected };
        }

        // Handle regular money actions
        if (action.value > 0) {
            state.addCredits(playerSlot, action.value);
        } else {
            const amount = Math.abs(action.value);
            // Card payments are mandatory - allow negative credits
            state.forceSubtractCredits(playerSlot, amount);
            addToLotteryPool(state, amount);
        }
        return { success: true, credits: action.value };
    }

    /**
     * Handle jail action
     */
    private static handleJailAction(state: GalactopolyGameState, playerSlot: number): { success: boolean } {
        state.putPlayerInJail(playerSlot);
        return { success: true };
    }

    /**
     * Handle get out of jail action
     */
    private static handleGetOutOfJailAction(state: GalactopolyGameState, playerSlot: number): { success: boolean } {
        state.addGetOutOfJailCard(playerSlot);
        return { success: true };
    }

    /**
     * Handle repairs action
     */
    private static handleRepairsAction(
        state: GalactopolyGameState,
        playerSlot: number,
        action: { perHouse?: number; perHotel?: number }
    ): { success: boolean; credits?: number; error?: string } {
        let totalCost = 0;
        const playerProps = state.getPlayerProperties(playerSlot);

        for (const propId of playerProps) {
            if (state.isPropertyMortgaged(propId)) continue;

            const { colonies, cities } = state.getBuildingCount(propId);
            if (action.perHouse && colonies > 0) {
                totalCost += colonies * action.perHouse;
            }
            if (action.perHotel && cities > 0) {
                totalCost += cities * action.perHotel;
            }
        }

        if (totalCost > 0) {
            // Card repairs are mandatory - allow negative credits
            state.forceSubtractCredits(playerSlot, totalCost);
            addToLotteryPool(state, totalCost);
        }
        return { success: true, credits: -totalCost };
    }

    /**
     * Handle lottery action
     */
    private static handleLotteryAction(
        state: GalactopolyGameState,
        playerSlot: number,
        action: { value?: number }
    ): { success: boolean; credits?: number } {
        if (action.value) {
            if (state.state.settings.lotteryIncludesFees) {
                addToLotteryPool(state, action.value);
            } else {
                state.addCredits(playerSlot, action.value);
            }
        }
        return { success: true, credits: action.value };
    }
}
