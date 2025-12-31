/**
 * AI Jail Handler
 * Handles AI player turns when in jail
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { AiActionExecutor } from './AiActionExecutor';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';

export interface JailTurnResult {
    stillInJail: boolean;
    turnEnded: boolean;
    gameState: GalactopolyGameState;
}

export class AiJailHandler {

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
        await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, playerName);
    }

    private static async handleMovementAfterDoublesEscape(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        rollStartPosition: number,
        roll: { die1: number; die2: number; total: number },
        actions: AiAction[]
    ): Promise<{ newPosition: number; isDiagonal: boolean; passedHyperwarp: boolean; goToPrisonPosition: number | null }> {
        let newPosition = rollStartPosition;
        let isDiagonal = false;
        let passedHyperwarp = false;
        let goToPrisonPosition: number | null = null;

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
            // Store the "go to prison" position before we move to prison
            goToPrisonPosition = newPosition; // Position 30 (go to prison space)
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

        return { newPosition, isDiagonal, passedHyperwarp, goToPrisonPosition };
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
            await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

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
        const { newPosition, isDiagonal, goToPrisonPosition } = await this.handleMovementAfterDoublesEscape(
            gameState,
            playerSlot,
            playerName,
            rollStartPosition,
            roll,
            actions
        );

        // Create movement replay(s) for this roll
        // When landing on "go to prison", create two replays:
        // 1. Stepwise movement from starting position to "go to prison" space (position 30)
        // 2. Diagonal movement from "go to prison" to prison (position 0)
        if (isDiagonal && goToPrisonPosition !== null) {
            // First replay: Stepwise movement to "go to prison" space
            AiActionExecutor.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                goToPrisonPosition,
                roll,
                false // Not diagonal
            );
            
            // Second replay: Diagonal movement from "go to prison" to prison
            // Use a slightly later timestamp to ensure proper ordering
            const baseTimestamp = Date.now();
            AiActionExecutor.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                goToPrisonPosition,
                0, // Prison
                roll,
                true, // Diagonal
                baseTimestamp + 1 // Slightly later timestamp
            );
        } else {
            // Normal movement replay
            AiActionExecutor.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                newPosition,
                roll,
                isDiagonal
            );
        }

        gameState.state.hasRolled = true;
        await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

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

