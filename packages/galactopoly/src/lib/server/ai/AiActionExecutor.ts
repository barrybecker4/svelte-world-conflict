/**
 * AI Action Executor
 * Shared utilities for executing AI actions and managing game state
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import type { AiAction } from './AiDecisionMaker';

export class AiActionExecutor {
    /**
     * Persist game state and notify clients via WebSocket
     */
    static async persistAndNotify(
        gameState: GalactopolyGameState,
        gameId: string,
        gameStorage: GameStorage
    ): Promise<void> {
        // Save game state
        const game = await gameStorage.getGame(gameId);
        if (game) {
            game.gameState = gameState.toJSON();
            game.lastUpdateAt = Date.now();
            await gameStorage.saveGame(game);
        }

        // Broadcast update
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, gameState.toJSON());
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }
    }

    /**
     * Create and store a movement replay in the game state
     */
    static createAndStoreMovementReplay(
        gameState: GalactopolyGameState,
        gameId: string,
        playerSlot: number,
        rollStartPosition: number,
        newPosition: number,
        roll: { die1: number; die2: number; total: number },
        isDiagonal: boolean,
        timestamp?: number
    ): void {
        // For diagonal moves without dice roll (second replay in "go to prison" sequence),
        // calculate spaces based on the positions
        const spaces = isDiagonal ? 0 : roll.total;
        const replayTimestamp = timestamp ?? Date.now();
        
        const movementReplay: MovementReplay = {
            id: `movement-${gameId}-${replayTimestamp}-${playerSlot}-${Math.random()}`,
            playerSlotIndex: playerSlot,
            fromPosition: rollStartPosition,
            toPosition: newPosition,
            spaces,
            // Only include diceRoll for the first replay (stepwise movement to "go to prison")
            diceRoll: isDiagonal ? undefined : {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total
            },
            isDiagonal,
            timestamp: replayTimestamp
        };

        if (!gameState.state.recentMovementReplays) {
            gameState.state.recentMovementReplays = [];
        }
        gameState.state.recentMovementReplays.push(movementReplay);
        if (gameState.state.recentMovementReplays.length > 10) {
            gameState.state.recentMovementReplays.shift();
        }
    }

    /**
     * Handle buy property action
     */
    private static async handleBuyProperty(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.propertyId) return;

        const result = PropertyManager.buyProperty(gameState, playerSlot, decision.propertyId);
        if (result.success) {
            actions.push(decision);
        } else {
            actions.push({
                type: 'decline-property',
                propertyId: decision.propertyId,
                propertyName: decision.propertyName,
                message: `<strong>${playerName}</strong> cannot buy <strong>${decision.propertyName}</strong>: ${result.error}`
            });
        }
    }

    /**
     * Handle pay rent action
     */
    private static async handlePayRent(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.propertyId || decision.rent === undefined || decision.ownerSlot === undefined) {
            return;
        }

        if (gameState.canAfford(playerSlot, decision.rent)) {
            gameState.subtractCredits(playerSlot, decision.rent);
            gameState.addCredits(decision.ownerSlot, decision.rent);
            actions.push(decision);
        } else {
            // TODO: Handle bankruptcy
            actions.push({
                type: 'pay-rent',
                propertyId: decision.propertyId,
                rent: decision.rent,
                ownerSlot: decision.ownerSlot,
                message: `<strong>${playerName}</strong> cannot afford rent of ${decision.rent} credits`
            });
        }
    }

    /**
     * Handle draw card action
     */
    private static async handleDrawCard(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.cardType) return;

        const card = decision.cardType === 'random-events'
            ? CardManager.drawChanceCard(gameState)
            : CardManager.drawSocialAdminCard(gameState);

        const result = CardManager.executeCardAction(gameState, playerSlot, card);
        if (result.success) {
            actions.push({
                type: 'draw-card',
                cardType: decision.cardType,
                message: `<strong>${playerName}</strong> draws <strong>${card.title}</strong>: ${card.description}`
            });
        }
    }

    /**
     * Handle pay tax action
     */
    private static async handlePayTax(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.taxType) return;

        const result = decision.taxType === 'wealth-tax'
            ? TaxManager.payWealthTax(gameState, playerSlot)
            : TaxManager.payLuxuryTax(gameState, playerSlot);

        const taxName = decision.taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
        
        if (result.success) {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `<strong>${playerName}</strong> pays ${result.amount} credits in ${taxName}`
            });
        } else {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `<strong>${playerName}</strong> cannot pay tax: ${result.error}`
            });
        }
    }

    /**
     * Execute an AI decision
     */
    static async executeDecision(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        switch (decision.type) {
            case 'buy-property':
                await this.handleBuyProperty(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'pay-rent':
                await this.handlePayRent(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'draw-card':
                await this.handleDrawCard(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'decline-property':
                actions.push(decision);
                break;

            case 'pay-tax':
                await this.handlePayTax(gameState, playerSlot, decision, actions, playerName);
                break;

            default:
                // No action needed
                break;
        }
    }
}

