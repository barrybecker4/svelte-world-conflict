/**
 * AI Jail Handler
 * Handles AI player turns when in jail
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';

export interface JailTurnResult {
    stillInJail: boolean;
    turnEnded: boolean;
    gameState: GalactopolyGameState;
}

export class AiJailHandler {
    private static async persistAndNotify(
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
                message: `${playerName} cannot buy ${decision.propertyName}: ${result.error}`
            });
        }
    }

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
                message: `${playerName} cannot afford rent of ${decision.rent} credits`
            });
        }
    }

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
                message: `${playerName} draws ${card.title}: ${card.description}`
            });
        }
    }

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
                message: `${playerName} pays ${result.amount} credits in ${taxName}`
            });
        } else {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `${playerName} cannot pay tax: ${result.error}`
            });
        }
    }

    private static async executeDecision(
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

    private static createAndStoreMovementReplay(
        gameState: GalactopolyGameState,
        gameId: string,
        playerSlot: number,
        rollStartPosition: number,
        newPosition: number,
        roll: { die1: number; die2: number; total: number },
        isDiagonal: boolean
    ): void {
        const movementReplay: MovementReplay = {
            id: `movement-${gameId}-${Date.now()}-${playerSlot}-${Math.random()}`,
            playerSlotIndex: playerSlot,
            fromPosition: rollStartPosition,
            toPosition: newPosition,
            spaces: isDiagonal ? 0 : roll.total,
            diceRoll: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total
            },
            isDiagonal,
            timestamp: Date.now()
        };

        if (!gameState.state.recentMovementReplays) {
            gameState.state.recentMovementReplays = [];
        }
        gameState.state.recentMovementReplays.push(movementReplay);
        if (gameState.state.recentMovementReplays.length > 10) {
            gameState.state.recentMovementReplays.shift();
        }
    }

    private static tryEscapeWithCard(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): boolean {
        const hasJailCard = gameState.getGetOutOfJailCards(playerSlot) > 0;
        if (!hasJailCard) return false;

        const used = gameState.useGetOutOfJailCard(playerSlot);
        if (used) {
            gameState.releaseFromJail(playerSlot);
            actions.push({
                type: 'none',
                message: `${playerName} uses a Get Out of Jail Free card`
            });
            return true;
        }
        return false;
    }

    private static tryEscapeWithFine(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        jailTurns: number,
        actions: AiAction[]
    ): boolean {
        const canAffordFine = gameState.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        const isLastTurn = jailTurns >= (GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1);

        if (!canAffordFine || !isLastTurn) return false;

        // On the last allowed jail turn, pay if possible so the AI doesn't deadlock the game.
        gameState.subtractCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
        gameState.releaseFromJail(playerSlot);
        actions.push({
            type: 'none',
            message: `${playerName} pays ${GALACTOPOLY_CONSTANTS.JAIL_FINE} credits to get out of prison`
        });
        return true;
    }

    private static handleFailedDoublesRoll(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): void {
        gameState.incrementJailTurns(playerSlot);
        gameState.state.doublesCount = 0;
        gameState.state.hasRolled = true; // Turn consumed by jail attempt

        actions.push({
            type: 'none',
            message: `${playerName} doesn't roll doubles and remains in prison`
        });
    }

    private static handleGoToPrisonSpace(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): { newPosition: number; isDiagonal: boolean } {
        gameState.putPlayerInJail(playerSlot);
        const prisonPosition = 0;
        gameState.setPlayerPosition(playerSlot, prisonPosition);
        gameState.state.doublesCount = 0; // Reset doubles count so turn can end
        actions.push({
            type: 'none',
            message: `${playerName} lands on Go to Interstellar Prison and is sent to prison`
        });
        return { newPosition: prisonPosition, isDiagonal: true };
    }

    private static async handleNormalLanding(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        newPosition: number,
        rollTotal: number,
        passedHyperwarp: boolean,
        actions: AiAction[]
    ): Promise<void> {
        const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, rollTotal);
        landingAction.passedHyperwarp = passedHyperwarp;
        const decision = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);
        await this.executeDecision(gameState, playerSlot, decision, actions, playerName);
    }

    private static async handleMovementAfterDoublesEscape(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        rollStartPosition: number,
        roll: { die1: number; die2: number; total: number },
        actions: AiAction[]
    ): Promise<{ newPosition: number; isDiagonal: boolean; passedHyperwarp: boolean }> {
        let newPosition = rollStartPosition;
        let isDiagonal = false;
        let passedHyperwarp = false;

        if (wouldPassHyperwarp(rollStartPosition, roll.total)) {
            passedHyperwarp = true;
            actions.push({
                type: 'none',
                message: `${playerName} passes Hyperwarp and collects ${gameState.state.settings.hyperwarpPassingAmount} credits`
            });
        }

        newPosition = gameState.movePlayer(playerSlot, roll.total);

        // Handle "go to prison" space
        const space = gameState.getBoardSpaceAtPosition(newPosition);
        if (space?.type === 'go-to-prison') {
            const result = this.handleGoToPrisonSpace(gameState, playerSlot, playerName, actions);
            newPosition = result.newPosition;
            isDiagonal = result.isDiagonal;
        } else {
            await this.handleNormalLanding(
                gameState,
                playerSlot,
                playerName,
                newPosition,
                roll.total,
                passedHyperwarp,
                actions
            );
        }

        return { newPosition, isDiagonal, passedHyperwarp };
    }

    private static async attemptDoublesRoll(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<JailTurnResult | null> {
        const roll = DiceRoller.roll(gameState);
        gameState.state.lastDiceRoll = roll;

        actions.push({
            type: 'none',
            message: `${playerName} tries to roll doubles to escape: ${roll.die1} and ${roll.die2} (total: ${roll.total})`
        });

        if (!roll.isDoubles) {
            this.handleFailedDoublesRoll(gameState, playerSlot, playerName, actions);
            await this.persistAndNotify(gameState, gameId, gameStorage);

            return {
                stillInJail: true,
                turnEnded: true,
                gameState
            };
        }

        // Rolled doubles: release and move using this roll, then end turn.
        gameState.releaseFromJail(playerSlot);
        gameState.state.doublesCount = 0;

        actions.push({
            type: 'none',
            message: `${playerName} rolls doubles and escapes prison!`
        });

        const rollStartPosition = gameState.getPlayerPosition(playerSlot);
        const { newPosition, isDiagonal } = await this.handleMovementAfterDoublesEscape(
            gameState,
            playerSlot,
            playerName,
            rollStartPosition,
            roll,
            actions
        );

        // Create movement replay for this roll
        this.createAndStoreMovementReplay(
            gameState,
            gameId,
            playerSlot,
            rollStartPosition,
            newPosition,
            roll,
            isDiagonal
        );

        gameState.state.hasRolled = true;
        await this.persistAndNotify(gameState, gameId, gameStorage);

        return {
            stillInJail: gameState.isPlayerInJail(playerSlot),
            turnEnded: true,
            gameState
        };
    }

    /**
     * Process a jail turn for an AI player
     * Returns whether the player is still in jail and whether the turn ended
     */
    static async processJailTurn(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        gameId: string,
        gameStorage: GameStorage,
        actions: AiAction[]
    ): Promise<JailTurnResult> {
        // Check if player is in jail
        if (!gameState.isPlayerInJail(playerSlot)) {
            return {
                stillInJail: false,
                turnEnded: false,
                gameState
            };
        }

        actions.push({
            type: 'none',
            message: `${playerName} is in Interstellar Prison`
        });

        const jailTurns = gameState.getJailStatus(playerSlot)?.turns ?? 0;

        // Prefer using a card if available (fast path)
        if (this.tryEscapeWithCard(gameState, playerSlot, playerName, actions)) {
            return {
                stillInJail: false,
                turnEnded: false,
                gameState
            };
        }

        // Try paying fine on last turn
        if (this.tryEscapeWithFine(gameState, playerSlot, playerName, jailTurns, actions)) {
            return {
                stillInJail: false,
                turnEnded: false,
                gameState
            };
        }

        // If still in jail, attempt to roll doubles; if not doubles, the turn ends.
        if (gameState.isPlayerInJail(playerSlot)) {
            const result = await this.attemptDoublesRoll(
                gameState,
                playerSlot,
                playerName,
                gameId,
                gameStorage,
                actions
            );
            if (result) {
                return result;
            }
        }

        // If we got out via card/fine, proceed with a normal turn below.
        return {
            stillInJail: false,
            turnEnded: false,
            gameState
        };
    }
}

