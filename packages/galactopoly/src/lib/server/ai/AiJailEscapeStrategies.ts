/**
 * AI Jail Escape Strategies
 * Handles different strategies for AI players to escape from jail
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { AiAction } from './AiDecisionMaker';
import { AiActionExecutor } from './AiActionExecutor';
import { AiMovementReplayHandler } from './AiMovementReplayHandler';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import type { JailTurnResult } from './AiJailHandler';

export class AiJailEscapeStrategies {
    /**
     * Try to escape jail using a Get Out of Jail Free card
     */
    static tryEscapeWithCard(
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

    /**
     * Try to escape jail by paying a fine (only on last turn)
     */
    static tryEscapeWithFine(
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

    /**
     * Handle failed doubles roll attempt
     */
    static handleFailedDoublesRoll(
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

    /**
     * Handle movement after escaping jail with doubles
     */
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
            const result = AiActionExecutor.handleGoToPrisonSpace(gameState, playerSlot, playerName, actions);
            newPosition = result.newPosition;
            isDiagonal = result.isDiagonal;
        } else {
            await AiActionExecutor.handleNormalLanding(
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

    /**
     * Attempt to escape jail by rolling doubles
     */
    static async attemptDoublesRoll(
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
            AiMovementReplayHandler.createGoToPrisonMovementReplays(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                goToPrisonPosition,
                roll
            );
        } else {
            // Normal movement replay
            AiMovementReplayHandler.createAndStoreMovementReplay(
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
}

